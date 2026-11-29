/*
  ============================================================
  EDIT YOUR DETAILS HERE. Every page on the site (home, terms,
  refund, privacy, contact) reads from this file.
  Leave a field as "" to hide it / fall back to generic text.
  ============================================================
*/
window.SITE = {
  name: "Arpit Karwasara",
  linkedin: "https://www.linkedin.com/in/arpitkarwasara/",
  photo: "assets/arpit.jpg",       // falls back to initials if blank

  // Contact details: shown on the Contact page, footer and policies.
  // Razorpay's website review expects an email, a phone number and an address.
  email: "",                       // e.g. "you@example.com"
  phone: "",                       // e.g. "+91 98xxx xxxxx" (also shown for the Grievance Officer)
  address: "",                     // postal address, lines separated by \n
                                   // e.g. "Flat 12, Example Road\nJaipur, Rajasthan 302001\nIndia"
                                   // a city and state is enough if you'd rather not publish your full address

  policiesUpdated: "29 November 2026",

  // Education
  tumProgram: "M.Sc. Informatics",
  tumYears: "",                    // e.g. "2022 – 2025" (blank shows "Postgraduate · Munich, Germany")
  iitCampus: "IIT Mandi",
  iitDegree: "B.Tech, Computer Science & Engineering",
  iitYears: "Class of 2018",
  currentRole: "",                 // e.g. "Software Engineer at XYZ, Munich"

  about: "I did my B.Tech in Computer Science & Engineering at IIT Mandi and then my M.Sc. in Informatics at the Technical University of Munich. At TUM I specialised in machine learning, computer vision and cloud & distributed systems. My Master's thesis was on a scalable architecture for serving protein language model embeddings, and I did an interdisciplinary project on anomaly detection for camera devices with ParkDepot GmbH, a Munich company. I went through every step myself: the TUM aptitude assessment, APS, the blocked account, the visa and finding a flat in Munich. In a focused 1:1 call I'll share what actually worked, what to avoid, and how to position your profile for TUM.",
  skills: ["Machine Learning", "Deep Learning", "NLP", "Computer Vision", "Cloud Computing", "Distributed Systems", "Network Security", "German (A2)"],

  // Consultation
  fee: 1000,
  durationMins: 60,

  // Payments (Razorpay): the Payment Button embed is placed directly in the
  // pricing card in index.html (search for "payment_button_id"). razorpayPageUrl
  // is only used as a fallback if that embed is removed.
  razorpayPageUrl: "",             // e.g. "https://rzp.io/l/tum-consult"

  // Scheduling: shown as "pick a slot" link (set your Razorpay success redirect to this too)
  bookingUrl: ""                   // e.g. "https://calendly.com/you/tum-consultation"
};
