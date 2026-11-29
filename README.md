# TUM Masters Consultation Site

A single-page GitHub Pages site for booking paid 1:1 video consultations for Indian students applying to TUM.

## 1. Fill in your details

Edit `config.js`. Every page (home, terms, refund, privacy, contact) reads from it, and every field is commented.
Fill in `email`, `phone` and `address`: Razorpay's website review expects contact details. You are listed as the
Grievance Officer on the Contact page, as India's e-commerce rules require.

## Policy pages

`terms.html`, `refund.html`, `privacy.html` and `contact.html` are linked from the footer and next to the pay button.
They are written as reasonable starting templates, not legal advice. Review them, and keep the refund rules in line
with what you actually do. If you change the policies, update `policiesUpdated` in `config.js`.

## 2. Set up payments (Razorpay)

GitHub Pages only serves static files, so use a Razorpay option that needs **no backend**:

1. Razorpay Dashboard → **Payment Pages** (or **Payment Button**) → Create.
2. Amount: ₹1,000 (fixed). Add custom fields: Name, Email, WhatsApp number.
3. Under **after payment**, set the redirect URL to your booking calendar link (step 3).
4. The Payment Button embed code is already in `index.html` (search for `payment_button_id`). To switch buttons, replace that ID.
   If you remove the embed, the page falls back to `razorpayPageUrl` (a Payment Page link) and, if that is also blank, to your LinkedIn.

## 3. Set up scheduling

Create a free [Cal.com](https://cal.com) or [Calendly](https://calendly.com) event (60 min, Google Meet), and set `bookingUrl`.
Only show that link after payment (via the Razorpay redirect). Every booking should match a Razorpay payment, so check new bookings against your Razorpay dashboard.

## 4. Publish on GitHub Pages

Repo → **Settings → Pages** → Source: *Deploy from a branch* → choose the branch holding `index.html`, folder `/ (root)` → Save.
The site is served at **https://www.arpitkarwasara.in** (set by the `CNAME` file in this repo); `arpitkarwasara.in` redirects there.

### Custom domain DNS (at your domain registrar)

| Type | Name / Host | Value |
|---|---|---|
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| AAAA | `@` | `2606:50c0:8000::153` |
| AAAA | `@` | `2606:50c0:8001::153` |
| AAAA | `@` | `2606:50c0:8002::153` |
| AAAA | `@` | `2606:50c0:8003::153` |
| CNAME | `www` | `automatione2ehr-design.github.io` |

Then in the repo: Settings → Pages → Custom domain = `www.arpitkarwasara.in` → Save, and tick **Enforce HTTPS** once it becomes available.
