# Put the site on Vercel

About 20 minutes. You need a GitHub account with this repo, a Vercel account and a MongoDB Atlas database.

## 1. Database (MongoDB Atlas)

1. Open **Network Access** and allow `0.0.0.0/0`. Vercel's address changes, so it cannot be a fixed one.
2. Use a database user with a long password that can open only this app's database.

## 2. Import the repo

1. In Vercel choose **Add New > Project** and pick the repo.
2. Leave the build settings alone. They come from `vercel.json`.
3. Open **Environment Variables** and paste your settings (see the list below). Tick **Production** only. Otherwise test copies of the site would use your real database and send real emails.
4. For `APP_URL`, enter `https://` and any name for now, such as `https://my-site.vercel.app`. You correct it in step 4 of this guide.
5. Press **Deploy**.

## 3. File storage

1. In the project open **Storage > Create > Blob**, choose **Private** access and connect it to the project. Vercel adds the setting it needs itself. Until then, certificates and uploads answer `STORAGE_OFF`.
2. Open **Deployments** and redeploy, because a running deployment does not see new settings.

Logos, signatures, sent reports and large exports are kept there.

## 4. Set the address

1. Copy the site's address, for example `https://certificate-xyz.vercel.app`.
2. Set `APP_URL` to it, without a slash at the end, and redeploy.

**If you want your own domain, connect it now, before issuing real certificates.** The address is printed inside every QR code and cannot be changed afterwards.

## 5. First admin

On your own computer, with the same `MONGODB_URI`, `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` in `backend/.env`, run `npm run seed`. It is safe to run again.

## 6. Timer for scheduled reports

Vercel's free plan runs timed jobs only once a day, so use a free timer at [cron-job.org](https://cron-job.org):

1. Create a cron job with the address `https://your-site/api/cron`, every minute.
2. Under the advanced settings add a header: name `Authorization`, value `Bearer ` followed by your `CRON_SECRET`.
3. Press the test button. `200` or `202` means it works, `401` means the secret is wrong, `503` means `CRON_SECRET` is not set in Vercel, `500` means a job failed and the reason is in the Vercel logs.

On Vercel Pro you can change the schedule in `vercel.json` to `* * * * *` instead.

## 7. Check it

Sign in, add a course, issue a test certificate and scan its QR code. Use **Forgot password** with a real address to check email. Then create a scheduled report due in a few minutes.

For Razorpay, add the webhook `https://your-site/api/payments/webhook`.

## Settings

| Name | Secret | Notes |
|---|---|---|
| APP_URL | | The site's address |
| MONGODB_URI | yes | With the database name before the `?` |
| JWT_ACCESS_SECRET, IP_HASH_SECRET | yes | Long random values. Changing the first signs everyone out |
| CRON_SECRET | yes | Long random value. The same one goes into cron-job.org |
| BLOB_STORE_ID | | Added by Vercel in step 3 |
| SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS | yes | Your mail server. Gmail needs an app password |
| MAIL_FROM | | An address the mail server may send from |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET | yes | Only for online payments |
| API_DOCS | | `false` hides the API documentation at `/api/docs` and `/api/openapi.json`. Without it, only super admins can read it |

The rest are listed in `backend/.env.example` and have sensible defaults. After changing a setting, redeploy.

## Good to know

- Student files can be up to 4 MB on Vercel.
- Vercel's free plan is for personal, non-commercial use. A site that takes payments needs the Pro plan.
- Every push to the main branch updates the site.
- Do not put another proxy, such as Cloudflare's orange cloud, in front of the site. Sign-in limits would then count all visitors together.
- Gmail limits how many emails an account may send per day. For large batches use a mail service.
