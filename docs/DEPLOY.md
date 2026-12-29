# ডিপ্লয় গাইড (VPS, ধাপে ধাপে)

লক্ষ্য: একটা Ubuntu VPS এ Docker দিয়ে অ্যাপ + MongoDB + Caddy (অটো HTTPS) চালানো। ক্লিনিকের সাবডোমেইন (`fahim.yourapp.com`) ও নিজস্ব ডোমেইন (`fahimdiagnostic.com`) দুটোই চলবে।

## ০. কী লাগবে

- Ubuntu 22.04/24.04 VPS: কমপক্ষে ২ vCPU, ২ GB RAM (৪ GB ভালো), ২০ GB ডিস্ক। (বাংলাদেশ থেকে সিঙ্গাপুর/মুম্বাই রিজিয়ন সাধারণত দ্রুত।)
- একটা ডোমেইন (যেমন `yourapp.com`) যার DNS আপনি বদলাতে পারেন।
- সার্ভারের পাবলিক IP (ধরা যাক `203.0.113.10`)।

## ১. DNS সেট করুন

আপনার ডোমেইনের DNS প্যানেলে এই A রেকর্ড যোগ করুন (সবার মান আপনার সার্ভারের IP):

| নাম | টাইপ | মান |
|---|---|---|
| `@` (yourapp.com) | A | 203.0.113.10 |
| `www` | A | 203.0.113.10 |
| `admin` | A | 203.0.113.10 |
| `*` (ওয়াইল্ডকার্ড) | A | 203.0.113.10 |

ওয়াইল্ডকার্ড রেকর্ডের কারণে প্রতিটা নতুন ক্লিনিকের সাবডোমেইন আলাদা DNS ছাড়াই কাজ করে। ক্লিনিকের নিজস্ব ডোমেইন (`fahimdiagnostic.com`) চাইলে ওই ডোমেইনের মালিক নিজের DNS এ `@` ও `www` এ একই IP বসাবে। ধাপ ৯ দেখুন।

## ২. সার্ভার প্রস্তুত (প্রথমবার)

SSH দিয়ে ঢুকে (`ssh root@203.0.113.10`):

```bash
apt update && apt upgrade -y
adduser deploy && usermod -aG sudo deploy        # নিজের ইউজার; এরপর deploy দিয়ে ঢুকুন
# SSH কী কপি করে নিয়ে /etc/ssh/sshd_config এ PasswordAuthentication no করুন, তারপর: systemctl restart ssh

# ফায়ারওয়াল: শুধু SSH, HTTP, HTTPS
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp && ufw enable

# Docker
curl -fsSL https://get.docker.com | sh
usermod -aG docker deploy
apt install -y fail2ban && systemctl enable --now fail2ban
```

লগআউট করে `deploy` ইউজারে আবার ঢুকুন। `docker compose version` চালিয়ে দেখুন কাজ করছে।

> MongoDB ও অ্যাপের পোর্ট ইচ্ছা করেই হোস্টে খোলা হয়নি (compose এ `ports` নেই)। শুধু Caddy ৮০/৪৪৩ খোলে।

## ৩. কোড নামান

```bash
sudo mkdir -p /opt/diagnostic-saas && sudo chown deploy:deploy /opt/diagnostic-saas
cd /opt/diagnostic-saas
git clone <আপনার-রিপো-URL> .        # অথবা zip আপলোড করে unzip করুন
```

## ৪. কনফিগার

```bash
cd /opt/diagnostic-saas/deploy
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

বদলাতে হবে: `ROOT_DOMAIN`, `ADMIN_HOST`, `ACME_EMAIL`, সব `CHANGE_ME`। র‍্যান্ডম মান বানাতে:

```bash
openssl rand -hex 24       # পাসওয়ার্ড ও INTERNAL_SECRET এর জন্য
openssl rand -base64 32    # BETTER_AUTH_SECRET এর জন্য
```

`MONGO_APP_PASSWORD` এ `@ : / ?` জাতীয় চিহ্ন দেবেন না (URI ভাঙে); hex ব্যবহার করুন। `BETTER_AUTH_SECRET` পরে বদলালে সবাই লগআউট হয়ে যাবে, কিন্তু ডেটা নষ্ট হয় না।

## ৫. চালু করুন

```bash
cd /opt/diagnostic-saas/deploy
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production ps          # সবগুলো Up/healthy হওয়া পর্যন্ত অপেক্ষা (প্রথম বিল্ডে ৩-৮ মিনিট)
docker compose --env-file .env.production logs -f app  # Ctrl+C দিয়ে বেরোন
```

ইনডেক্স তৈরি (প্রথমবার ও প্রতিটা আপডেটের পর):

```bash
docker compose --env-file .env.production --profile tools run --rm tools node deploy/scripts/sync-indexes.mjs
```

স্বাস্থ্য পরীক্ষা: `curl -s https://admin.yourapp.com/api/health` → `{"ok":true,"db":"up",...}`।

## ৬. প্রথম Super Admin

ব্রাউজারে `https://admin.yourapp.com` খুলুন → নিজে `/setup` এ নিয়ে যাবে। `.env.production` এর `SETUP_TOKEN` দিয়ে নাম, ইমেইল, পাসওয়ার্ড দিন। হয়ে গেলে `.env.production` এ `SETUP_TOKEN=` ফাঁকা করে `docker compose ... up -d` (অ্যাপ নতুন env নেবে)।

তারপর Super Admin থেকে "নতুন ক্লিনিক" বানান। ক্লিনিক খোলা যাবে `https://<slug>.yourapp.com` এ। প্রথমবার ঢুকলে Caddy কয়েক সেকেন্ডে সার্টিফিকেট নেয়।

## ৭. ডেমো ডেটা (ঐচ্ছিক, পরীক্ষার জন্য)

```bash
docker compose --env-file .env.production --profile tools run --rm tools \
  node deploy/scripts/seed-demo.mjs --force
```

`demo.yourapp.com` ক্লিনিক, ৩ জন ডাক্তার, ১০টা টেস্ট, ৮ জন রোগী তৈরি হবে। স্ক্রিপ্ট শেষে অ্যাডমিন ইমেইল ও এলোমেলো পাসওয়ার্ড ছাপবে। লাইভ সিস্টেমে ডেমো রাখতে চাইলে পরে ওই ক্লিনিক স্থগিত করুন। `--force` ছাড়া production এ স্ক্রিপ্ট চলে না।

## ৮. দৈনিক ব্যাকআপ

```bash
chmod +x /opt/diagnostic-saas/deploy/scripts/*.sh
/opt/diagnostic-saas/deploy/scripts/backup.sh        # একবার হাতে চালিয়ে দেখুন: /opt/diagnostic-saas/backups এ ফাইল হবে
crontab -e
```

crontab এ এই লাইন (প্রতিদিন রাত ২:৩০):

```
30 2 * * * /opt/diagnostic-saas/deploy/scripts/backup.sh >> /var/log/diag-backup.log 2>&1
```

- ডিফল্ট ১৪ দিনের ব্যাকআপ থাকে (`RETENTION_DAYS=30` env দিয়ে বদলান)। ফাইল `gzip -t` দিয়ে যাচাই হয়, খালি/নষ্ট হলে সংরক্ষিত হয় না।
- **শুধু একই সার্ভারে ব্যাকআপ যথেষ্ট নয়।** সার্ভার হারালে ব্যাকআপও যায়। `backup.sh` এর শেষে `rclone`/`rsync` লাইন চালু করে অন্য জায়গায় (অন্য সার্ভার, S3/Backblaze/Google Drive) কপি করুন।
- ব্যাকআপে রোগীর তথ্য আছে: ফাইল `600` পারমিশনে, অফসাইটে এনক্রিপ্টেড রাখুন।

### রিস্টোর (দুর্যোগের পর)

```bash
cd /opt/diagnostic-saas/deploy
./scripts/restore.sh ../backups/diagnostic_saas-20261206-023000.archive.gz
```

এটা অ্যাপ বন্ধ করে ডাটাবেস ব্যাকআপের অবস্থায় ফেরায় (`yes` লিখে নিশ্চিত করতে হয়), ইনডেক্স সিঙ্ক করে, অ্যাপ চালু করে। নতুন সার্ভারে করলে আগে ধাপ ২-৫ সেরে (ডেটা ছাড়া) তারপর রিস্টোর।

### রিস্টোর টেস্ট (মাসে একবার, ব্যাকআপ আসলেই কাজ করে কিনা)

লাইভ ডাটাবেসে হাত না দিয়ে আলাদা অস্থায়ী ডাটাবেসে ফেরায়:

```bash
cd /opt/diagnostic-saas/deploy
./scripts/restore-test.sh            # সবচেয়ে নতুন ব্যাকআপ; নির্দিষ্টটা চাইলে পথ দিন
```

প্রত্যাশিত শেষ লাইন: `সফল: ব্যাকআপ ফেরানো যায়`, আর "লাইভ" ও "রিস্টোর" লাইনে clinics/user/patients/invoices এর সংখ্যা প্রায় মেলে (ব্যাকআপের পরে আসা নতুন ডেটা বাদে)। তারিখসহ ফলাফল খাতায় লিখে রাখুন।

**হাতে-কলমে পূর্ণ পরীক্ষা (বছরে ১-২ বার):** আলাদা একটা সস্তা VPS এ ধাপ ২-৫ করে `restore.sh` চালান, তারপর Super Admin ও একটা ক্লিনিকে ঢুকে রোগী/ইনভয়েস দেখুন।

## ৯. ক্লিনিকের নিজস্ব ডোমেইন

১. ক্লিনিকের মালিক নিজের ডোমেইনের DNS এ `@` ও `www` এ আপনার সার্ভার IP বসায় (A রেকর্ড)।
২. Super Admin → ক্লিনিক এডিট → "নিজস্ব ডোমেইন" এ `fahimdiagnostic.com` লিখে সেভ (প্যাকেজে অনুমতি থাকতে হবে)।
৩. `https://fahimdiagnostic.com` খুলুন। Caddy প্রথম রিকোয়েস্টে `…/api/internal/domain-check` দিয়ে যাচাই করে, ডোমেইন ডাটাবেসে থাকলে সার্টিফিকেট নেয়।

DNS ছড়াতে ১০ মিনিট–কয়েক ঘণ্টা লাগতে পারে। সার্টিফিকেট না এলে `docker compose ... logs caddy` দেখুন। DNS ঠিক না থাকলে Let's Encrypt ব্যর্থ হয় এবং বারবার চেষ্টায় সীমায় আটকাতে পারে (কয়েক ঘণ্টা অপেক্ষা)।

অজানা ডোমেইনে সার্টিফিকেট ইস্যু হয় না: `domain-check` শুধু ডাটাবেসের ক্লিনিক, অ্যাডমিন ও রুট হোস্টে 200 দেয়, আর `INTERNAL_SECRET` ছাড়া কেউ ডাকতে পারে না।

> **ঐচ্ছিক ওয়াইল্ডকার্ড সার্টিফিকেট:** On-Demand এর বদলে একটা `*.yourapp.com` সার্টিফিকেট চাইলে DNS-চ্যালেঞ্জ প্লাগইন সহ Caddy বিল্ড লাগে (যেমন Cloudflare)। `Caddyfile` এর শেষের মন্তব্য দেখুন। শুরুতে On-Demand ই যথেষ্ট।

## ১০. আপডেট করা

```bash
cd /opt/diagnostic-saas && git pull
/opt/diagnostic-saas/deploy/scripts/backup.sh          # আগে ব্যাকআপ
cd deploy
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production --profile tools run --rm tools node deploy/scripts/sync-indexes.mjs
curl -s https://admin.yourapp.com/api/health
```

সমস্যা হলে আগের কমিটে `git checkout <কমিট>` করে আবার `up -d --build`। ডাটাবেস স্কিমা পরিবর্তন থাকলে ব্যাকআপ থেকে ফেরান।

## ১১. রুটিন দেখভাল

| কাজ | কত দিন পর |
|---|---|
| `curl .../api/health` বা আপটাইম মনিটর (UptimeRobot ইত্যাদি) | ৫ মিনিটে |
| ব্যাকআপ ফাইল তৈরি হচ্ছে কিনা (`ls -lh backups`) | সাপ্তাহিক |
| `restore-test.sh` | মাসিক |
| `apt upgrade`, `docker compose pull && up -d --build` | মাসিক |
| `df -h` (ডিস্ক), `docker system prune -f` | মাসিক |
| Super Admin → সাবস্ক্রিপশন → "শীঘ্রই শেষ" ফিল্টার | সাপ্তাহিক |

## ১২. সমস্যা সমাধান

| লক্ষণ | কী দেখবেন |
|---|---|
| ক্লিনিক সাইটে সার্টিফিকেট ত্রুটি | DNS ঠিক আছে? `docker compose logs caddy`। ক্লিনিক ডাটাবেসে আছে? slug/ডোমেইন বানান। |
| `/api/internal/domain-check` 404 (ভেতর থেকে) | `INTERNAL_SECRET` কমপক্ষে ১৬ অক্ষর ও Caddy এবং অ্যাপে একই? (`.env.production` এ একটাই জায়গা, দুটোই এটা পড়ে।) |
| লগইনে "Invalid origin" | Caddy `Host` অপরিবর্তিত পাঠাচ্ছে? Caddyfile বদলাবেন না। ক্লিনিক ডাটাবেসে আছে? |
| সবাই এক IP থেকে লক হচ্ছে | `TRUST_PROXY=1` আছে? Caddy ছাড়া সরাসরি অ্যাপে ঢুকছেন না তো? |
| অ্যাপ `unhealthy` | `docker compose logs app`; MongoDB URI/পাসওয়ার্ড ভুল বা Mongo এখনো চালু হয়নি। |
| `staff_limit_reached` | প্যাকেজের সর্বোচ্চ সক্রিয় স্টাফ পূর্ণ: কাউকে নিষ্ক্রিয় করুন বা Super Admin থেকে প্যাকেজ/সীমা বাড়ান। |
| ক্লিনিক আবার চালু করার পরও ঢুকতে পারে না | মেয়াদ শেষ: সাবস্ক্রিপশন পেজে পেমেন্ট/নবায়ন করুন। |
| MongoDB পাসওয়ার্ড বদলানো | `mongo-init.sh` শুধু প্রথমবার চলে। পরে বদলাতে `mongosh` দিয়ে `db.changeUserPassword` করুন, তারপর `.env.production`। |
