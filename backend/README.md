# SkillNest backend

SkillNest is the API for a course platform. Instructors create courses and upload lessons. Students can browse courses, enroll, and leave reviews. The backend uses Node.js, Express, and MongoDB with Mongoose. It exposes 28 API endpoints across authentication, course management, profiles, and payments.

## Run a local demo

You need Git, Node.js with npm, and a running MongoDB instance. The steps below were tested with Node.js 24.22.3 and MongoDB 7.0.14. The demo reads the course catalog and works with an empty database.

1. Clone the project and install the backend dependencies from the lockfile.

   ```sh
   git clone https://github.com/AMAN3561/SkillNest.git
   cd SkillNest/backend
   npm ci
   ```

2. Start your local MongoDB service, or use a MongoDB Atlas development database. In the `backend` directory, create a file named `.env` with these settings. Replace `MONGODB_URL` if using Atlas.

   ```dotenv
   MONGODB_URL=mongodb://127.0.0.1:27017/skillnest
   RAZORPAY_KEY=local_demo_only
   RAZORPAY_SECRET=local_demo_only
   ```

   SkillNest creates its Razorpay client during startup. These placeholders let the public catalog demo run without a Razorpay account. Creating payment orders requires a real pair of Razorpay test keys.

3. Start the API from the same directory.

   ```sh
   npm start
   ```

   The default port is `4000`. Wait for `DB connected successfully` in the terminal. For development with automatic restarts, use `npm run dev`.

4. In another terminal, try both requests. You can also open either URL in your browser.

   ```sh
   curl http://localhost:4000/
   curl http://localhost:4000/api/v1/course/showAllCategories
   ```

   The first request checks that Express is responding. The second reads from MongoDB. On a fresh database, the requests return the following responses.

   ```json
   {"success":true,"message":"Your server is up and running"}
   ```

   ```json
   {"success":true,"data":[]}
   ```

## Course checkout integration tests

The [checkout tests](test/course-checkout.test.js) sign in a student through the local API, send HTTP requests to the payment route and read back the enrollment records from a temporary MongoDB instance. The Razorpay order call uses a test double. No gateway account, payment or project `.env` is required.

- For a new course priced at ₹499, checkout asks Razorpay for one INR order of 49,900 paise with the correct course and student IDs. Creating the order leaves enrollment pending.
- For a course the student already owns, checkout returns `success: false`, makes zero gateway calls and preserves the existing enrollment.

From the repository root, run:

```sh
cd backend
npm ci
npm run test:checkout
```

Use Node.js 22 or newer. The first run may download the MongoDB binary.

## Configure additional features

Add the variables for the features you want to exercise to `backend/.env`, then restart the API. Keep credentials local. The backend's `.gitignore` already excludes this file.

| Feature | Environment variables | What to supply |
| --- | --- | --- |
| Authentication | `JWT_SECRET` | A randomly generated secret for signing login tokens. |
| OTP, password recovery, and enrollment emails | `MAIL_HOST`, `MAIL_USER`, `MAIL_PASS` | SMTP host, username, and password for a development mail account. |
| Course and profile media | `CLOUD_NAME`, `API_KEY`, `API_SECRET`, `FOLDER_NAME` | Cloudinary cloud name, API credentials, and destination folder. |
| Razorpay orders | `RAZORPAY_KEY`, `RAZORPAY_SECRET` | A matched test-mode key ID and secret for creating test orders. |
| Frontend origin and password reset links | `FRONTEND_URL` | Your frontend origin. The local frontend defaults to `http://localhost:3000`. |
| Backend port | `PORT` | Optional. If changed, update the URLs in the demo commands. |

**Webhook configuration.** The current webhook handler uses a hard-coded signing secret. Before connecting a Razorpay webhook, move that secret into server-side configuration, set a fresh matching secret in Razorpay, and verify signatures against the original request body. The local catalog demo does not invoke the payment handler.

## Explore the API

| Area | Base path | Example |
| --- | --- | --- |
| [Courses and reviews](./routes/Course.js) | `/api/v1/course` | `GET /api/v1/course/getAllCourses` lists courses. |
| [Authentication](./routes/User.js) | `/api/v1/auth` | `POST /api/v1/auth/sendotp` starts email verification. |
| [Profiles](./routes/Profile.js) | `/api/v1/profile` | `GET /api/v1/profile/getEnrolledCourses` reads a signed-in user's courses. |
| [Payments](./routes/Payments.js) | `/api/v1/payment` | `POST /api/v1/payment/capturePayment` creates an order for an authenticated student. |
