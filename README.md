# TUM Masters Consultation Site

A single-page GitHub Pages site for booking paid 1:1 video consultations for Indian students applying to TUM.

## 1. Fill in your details

Open `index.html` and edit the `window.SITE = { ... }` block near the top. Every field is commented.
Copy your education, current role and skills from your LinkedIn profile. To add a photo, put it at `assets/arpit.jpg` and set `photo: "assets/arpit.jpg"`.

## 2. Set up payments (Razorpay)

GitHub Pages only serves static files, so use a Razorpay option that needs **no backend**:

1. Razorpay Dashboard → **Payment Pages** (or **Payment Button**) → Create.
2. Amount: ₹1,000 (fixed). Add custom fields: Name, Email, WhatsApp number.
3. Under **after payment**, set the redirect URL to your booking calendar link (step 3).
4. Paste the result into `index.html`:
   - Payment Button → `razorpayButtonId: "pl_..."` (embeds the button on the page), **or**
   - Payment Page → `razorpayPageUrl: "https://rzp.io/..."` (link-out button).

Until one of these is set, the pay button sends visitors to your LinkedIn.

## 3. Set up scheduling

Create a free [Cal.com](https://cal.com) or [Calendly](https://calendly.com) event (45 min, Google Meet), and set `bookingUrl`.
Only show that link after payment (via the Razorpay redirect). Every booking should match a Razorpay payment, so check new bookings against your Razorpay dashboard.

## 4. Publish on GitHub Pages

Repo → **Settings → Pages** → Source: *Deploy from a branch* → choose the branch holding `index.html`, folder `/ (root)` → Save.
The site goes live at `https://<username>.github.io/tum-masters/` within a minute or two. You can add a custom domain on the same page.
