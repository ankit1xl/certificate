# Run it with Docker on certificate.build1234.com

One container serves the website and the API on one address. The database stays outside: MongoDB Atlas or a server of your own.

## 1. Settings

Give these to the container: in the hosting panel under environment variables, or in a file named `.env` beside `docker-compose.yml`. Never commit that file.

| Variable | Value |
|---|---|
| `MONGODB_URI` | Address of the database. In Atlas, allow the IP address of the server |
| `JWT_ACCESS_SECRET`, `IP_HASH_SECRET` | Long random texts, 32 or more characters. When moving, keep the ones you have |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Email |
| `BLOB_READ_WRITE_TOKEN` | Only when moving from Vercel, see below |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Only for online payment |
| `TRUST_PROXY` | How many servers pass a request on before it reaches the container: 2 for Cloudflare plus nginx or a hosting panel, 1 for only one of them. A wrong number makes the limits on sign-in attempts count the wrong visitor |

`APP_URL` is already `https://certificate.build1234.com`, and port 5070 and the folder `/data` are set. `CRON_SECRET` is not needed: the container runs its own jobs.

With Docker Compose, write values with a `$` in them in single quotes.

## 2. Start

With Docker Compose on a server:

```
docker compose up -d --build
```

With a hosting panel (Coolify, Dokploy and similar): choose the repository and "Dockerfile", port `5070`, domain `certificate.build1234.com`, health check `/api/health`, and a lasting volume on `/data`. A folder mounted there must belong to user 1000.

Without Compose:

```
docker build -t certificate .
docker run -d --name certificate --init --restart unless-stopped --env-file .env -e TRUST_PROXY=2 -p 127.0.0.1:5070:5070 -v certificate-files:/data certificate
```

`--env-file` takes every character literally, so no quotes there.

## 3. HTTPS

The web server in front sends `certificate.build1234.com` to `127.0.0.1:5070` and allows uploads of at least 10 MB. For nginx:

```
location / {
  proxy_pass http://127.0.0.1:5070;
  client_max_body_size 10m;
  proxy_read_timeout 300s;
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

In Cloudflare, use SSL mode "Full (strict)". Only let Cloudflare reach the server's web ports, or visitors can pretend to have another address.

## 4. Check

`https://certificate.build1234.com/api/health` answers `"database":"connected"`. A new database needs the first admin once: set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`, run `docker exec certificate node scripts/seed.js`, then remove both. With Compose: `docker compose exec certificate node scripts/seed.js`.

## Moving from Vercel

- **Files:** logos, signatures and certificates are in the Vercel Blob store. Set its `BLOB_READ_WRITE_TOKEN` in the container and everything is found again. Without it, new files go to `/data` and the old ones are missing.
- **Old QR codes** keep pointing to the Vercel address. Leave that site running, or let it forward to the new address.
- **Links in emails** follow `APP_URL`, so they use the new address from the first start.
- **Razorpay:** change the webhook to `https://certificate.build1234.com/api/payments/webhook`.
- Switch off the job on cron-job.org once the Vercel site is no longer used.

Run one container only: request limits are counted in each one. Back up the database and `/data`.
