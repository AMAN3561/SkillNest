const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const { after, before, test } = require("node:test");
const bcrypt = require("bcrypt");
const cookieParser = require("cookie-parser");
const express = require("express");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const request = require("supertest");

// Set isolated test credentials before SkillNest constructs its Razorpay client.
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.RAZORPAY_KEY = "checkout_test_only";
process.env.RAZORPAY_SECRET = "checkout_test_only";

const { instance: razorpay } = require("../config/razorpay");
const authRoutes = require("../routes/User");
const paymentRoutes = require("../routes/Payments");
const Course = require("../models/Course");
const Profile = require("../models/Profile");
const User = require("../models/User");

let mongo, student, agent, openCourse, enrolledCourse;
const checkoutPath = "/api/v1/payment/capturePayment";

before(async () => {
    mongo = await MongoMemoryServer.create({ instance: { args: ["--nounixsocket"] } });
    await mongoose.connect(mongo.getUri("skillnest_checkout_test"));

    const app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use("/api/v1/auth", authRoutes);
    app.use("/api/v1/payment", paymentRoutes);
    agent = request.agent(app);

    const password = randomBytes(16).toString("hex");
    const profile = await Profile.create({});
    student = await User.create({
        firstName: "Test", lastName: "Student", email: "student@example.test",
        password: await bcrypt.hash(password, 4), accountType: "Student",
        image: "fixture.png", additionalDetails: profile._id
    });
    const details = {
        instructor: new mongoose.Types.ObjectId(), price: 499,
        status: "Published", tag: ["testing"]
    };
    openCourse = await Course.create({ ...details, courseName: "New course" });
    enrolledCourse = await Course.create({
        ...details, courseName: "Existing course", studentsEnrolled: [student._id]
    });
    await User.updateOne({ _id: student._id }, { $set: { courses: [enrolledCourse._id] } });
    await agent.post("/api/v1/auth/login").send({ email: student.email, password }).expect(200);
});

after(async () => {
    try {
        await mongoose.disconnect();
    } finally {
        if (mongo) await mongo.stop();
    }
});

test("checkout creates an INR order for the course price without granting access", async (t) => {
    const order = t.mock.method(razorpay.orders, "create", async ({ amount, currency }) => ({
        id: "order_local_fixture", amount, currency
    }));
    const { body } = await agent.post(checkoutPath).send({ course_id: openCourse.id }).expect(200);

    assert.equal(body.success, true);
    assert.equal(order.mock.callCount(), 1);
    const [options] = order.mock.calls[0].arguments;
    assert.equal(options.amount, 49900);
    assert.equal(options.currency, "INR");
    assert.deepEqual(options.notes, { courseId: openCourse.id, userId: student.id });
    assert.equal(body.orderId, "order_local_fixture");
    assert.equal(body.amount, 49900);
    assert.equal(body.currency, "INR");

    const course = await Course.findById(openCourse._id).lean();
    const account = await User.findById(student._id).lean();
    assert.deepEqual(course.studentsEnrolled, []);
    assert.equal(account.courses.map(String).includes(openCourse.id), false);
});

test("an enrolled student gets no second payment order", async (t) => {
    const order = t.mock.method(razorpay.orders, "create", async () => {
        throw new Error("Checkout should stop before contacting Razorpay");
    });
    const { body } = await agent.post(checkoutPath).send({ course_id: enrolledCourse.id }).expect(200);

    assert.equal(body.success, false);
    assert.equal(body.message, "Student is already enrolled");
    assert.equal(order.mock.callCount(), 0);
    const course = await Course.findById(enrolledCourse._id).lean();
    const account = await User.findById(student._id).lean();
    assert.deepEqual(course.studentsEnrolled.map(String), [student.id]);
    assert.deepEqual(account.courses.map(String), [enrolledCourse.id]);
});
