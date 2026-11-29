// Fills contact details from config.js into the policy and contact pages.
(function () {
  const S = window.SITE;
  const values = {
    name: S.name,
    email: S.email,
    phone: S.phone,
    address: S.address,
    linkedin: S.linkedin,
    updated: S.policiesUpdated,
    fee: "₹" + S.fee.toLocaleString("en-IN"),
    duration: S.durationMins + " minutes"
  };
  // Remove blocks whose field is empty, e.g. <div data-if="address">.
  document.querySelectorAll("[data-if]").forEach(el => {
    if (!values[el.dataset.if]) el.remove();
  });
  document.querySelectorAll("[data-ifnot]").forEach(el => {
    if (values[el.dataset.ifnot]) el.remove();
  });
  document.querySelectorAll("[data-f]").forEach(el => {
    const v = values[el.dataset.f];
    if (!v) return;
    if (el.dataset.f === "email") { el.textContent = v; el.href = "mailto:" + v; }
    else if (el.dataset.f === "phone") { el.textContent = v; el.href = "tel:" + v.replace(/[^+\d]/g, ""); }
    else if (el.dataset.f === "linkedin") { el.href = v; if (!el.textContent) el.textContent = v.replace(/^https?:\/\/(www\.)?/, ""); }
    else el.textContent = v;
  });
  // "Contact me" phrases: email if set, otherwise LinkedIn.
  document.querySelectorAll("[data-contact]").forEach(el => {
    if (S.email) { el.href = "mailto:" + S.email; el.textContent = S.email; }
    else { el.href = S.linkedin; el.textContent = "LinkedIn"; el.target = "_blank"; el.rel = "noopener"; }
  });
  const yr = document.getElementById("yr");
  if (yr) yr.textContent = new Date().getFullYear();
})();
