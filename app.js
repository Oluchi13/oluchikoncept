import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

const config = window.OLUCHI_CONFIG || {};
const supabase = createClient(config.supabaseUrl || "", config.supabasePublishableKey || "", {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

const SERVICE_DETAILS = [
  { title: "Video Production & Post-Production", desc: "Purposeful motion, powerful storytelling and a polished finish.", points: ["Video and cinematic editing", "Colour grading & motion graphics", "Promotional and corporate videos"], icon: "▣" },
  { title: "Photography & Videography", desc: "Images that preserve the moment and communicate the feeling.", points: ["Event coverage", "Studio and product photography", "Cinematography, interviews, documentaries"], icon: "◉" },
  { title: "Graphic Design & Branding", desc: "Distinctive identities that make a lasting impression.", points: ["Logo and brand identity", "Flyers, posters, business cards", "Social designs and mockups"], icon: "✳" },
  { title: "UI/UX Design", desc: "Thoughtful interfaces built around real people and real needs.", points: ["Website and mobile app UI", "UX research and wireframes", "Prototypes and design systems"], icon: "⌘" },
  { title: "Website Design & Development", desc: "Responsive digital homes that communicate and convert.", points: ["Business, corporate and portfolio sites", "E-commerce and landing pages", "Redesign, responsive builds, maintenance"], icon: "⌁" },
  { title: "Animation & Multimedia", desc: "Movement, dimension and visual ideas that come alive.", points: ["2D animation and 3D concepts", "Explainer videos", "Animated logos and intro/outro"], icon: "✧" }
];
const PORTFOLIO_CATEGORIES = ["Video Editing & Colour Grading", "Photography & Videography", "Graphic Design & Branding", "Flyers", "Promotional Mockups", "Animation & Multimedia", "UI/UX & Web"];
let activePortfolioFilter = "All";
let currentOwner = null;
let currentAdminTab = "home";
let notificationTimer = null;
let dashboardRealtimeChannel = null;
let realtimeRefreshTimer = null;
let creatingAccount = false;
let serviceRows = [];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const setFeedback = (el, message, kind = "") => {
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback ${kind}`.trim();
};
const showError = (error) => error?.message || "Something went wrong. Please try again.";
const dateLabel = (value) => value ? new Date(value).toLocaleString() : "-";
const mailLink = (email) => `mailto:${encodeURIComponent(email || "")}`;

// Mobile navigation
const menuToggle = $("#menuToggle");
const mainNav = $("#mainNav");
menuToggle?.addEventListener("click", () => {
  const open = mainNav.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
});
$$("#mainNav a").forEach(link => link.addEventListener("click", () => {
  mainNav.classList.remove("open");
  menuToggle?.setAttribute("aria-expanded", "false");
}));
$("#year").textContent = String(new Date().getFullYear());
$("#bookingForm [name=requested_date]")?.setAttribute("min", localToday());

// Optional owner-supplied media slots. Empty URLs deliberately leave clear placeholders.
if (config.introVideoUrl) {
  const video = $("#introVideo");
  video.src = config.introVideoUrl;
  if (config.introVideoPoster) video.poster = config.introVideoPoster;
  $("#videoPlaceholder")?.classList.add("hidden");
  $("#skipIntro")?.classList.remove("hidden");
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  video.muted = true; video.loop = true;
  if (!reduced) {
    // Autoplay muted + looping. If the browser blocks it (e.g. battery saver), start on the first touch or click.
    video.play().catch(() => {
      const start = () => video.play().catch(() => {});
      ["pointerdown", "touchstart", "scroll"].forEach(ev => window.addEventListener(ev, start, { once: true, passive: true }));
    });
  }
}
if (config.founderPortraitUrl) {
  const portrait = $("#founderPortrait");
  portrait.src = config.founderPortraitUrl;
  portrait.classList.remove("hidden");
  $(".portrait-placeholder")?.classList.add("hidden");
}

function renderServices(rows = []) {
  // Keep the public offer locked to the six approved studio services. Supabase
  // may customise descriptions, but cannot remove or rename these six entries.
  const merged = SERVICE_DETAILS.map((details, i) => {
    const row = rows.find(item => String(item.title || "").toLowerCase() === details.title.toLowerCase());
    return { ...details, ...(row || {}), title: details.title, desc: row?.description || details.desc, points: details.points, sort_order: i };
  });
  $("#serviceGrid").innerHTML = merged.map((s, i) => `
    <article class="service-card">
      <span class="service-no">${String(i + 1).padStart(2, "0")}</span><span class="service-icon">${escapeHtml(s.icon || "✳")}</span>
      <h3>${escapeHtml(s.title).replace(" &amp; ", " &amp;<br />")}</h3><p>${escapeHtml(s.desc)}</p>
      <ul>${(s.points || []).map(p => `<li>${escapeHtml(p)}</li>`).join("")}</ul>
      <a href="#quote" class="card-arrow" data-service="${escapeHtml(s.title)}" aria-label="Request a quote for ${escapeHtml(s.title)}">↗</a>
    </article>`).join("");
  const options = merged.slice(0, 6).map(s => `<option>${escapeHtml(s.title)}</option>`).join("");
  $$(".service-options").forEach(select => {
    const previous = select.value;
    select.innerHTML = `<option value="">Select a service</option>${options}`;
    if ([...select.options].some(o => o.value === previous)) select.value = previous;
  });
}

async function loadPublicServices() {
  try {
    const { data, error } = await supabase.from("services").select("title,description,sort_order,is_active").eq("is_active", true).order("sort_order");
    if (error) throw error;
    if (data?.length) {
      serviceRows = data;
      renderServices(data);
    }
  } catch (error) {
    console.warn("Services could not be refreshed from Supabase; showing the six configured services.", showError(error));
  }
}

const featuredWork = [
  { title: "Light No Go Off", category: "Graphic Design & Branding", description: "Cinematic movie poster artwork with bold 3D lettering.", media_url: "assets/work-light-no-go-off.jpg", wide: true },
  { title: "Colour Grading Session", category: "Video Editing & Colour Grading", description: "Node-based colour grade on a music video shoot.", media_url: "assets/work-colour-grading.jpg" },
  { title: "Timeline Edit", category: "Video Editing & Colour Grading", description: "Multi-track edit and finishing in DaVinci Resolve.", media_url: "assets/work-video-editing.jpg" },
  { title: "Mid-Year Convention", category: "Flyers", description: "Event flyer for a church convention.", media_url: "assets/work-mid-year-convention.jpg" },
  { title: "Edima Beauty Salon", category: "Flyers", description: "Services flyer for a beauty salon.", media_url: "assets/work-edima-beauty-salon.jpg", tall: true },
  { title: "Sunday Worship", category: "Flyers", description: "Weekly service announcement flyer.", media_url: "assets/work-sunday-worship.jpg" },
  { title: "Sunday Service", category: "Flyers", description: "Service invitation flyer with date and venue details.", media_url: "assets/work-sunday-service.jpg" },
  { title: "Josy White Gadget Signage", category: "Promotional Mockups", description: "3D wall signage concept for a gadget store.", media_url: "assets/work-josy-white-gadget.jpg" },
  { title: "Event Filming", category: "Photography & Videography", description: "On-location event coverage with a full camera rig.", media_url: "assets/work-event-filming.jpg", tall: true },
  { title: "Behind the Camera", category: "Photography & Videography", description: "Setting up a shoot on location.", media_url: "assets/founder-camera.jpg" }
];

function linkifyDescription(value) {
  const text = String(value || "");
  const urlPattern = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
  let result = "";
  let lastIndex = 0;

  for (const match of text.matchAll(urlPattern)) {
    const raw = match[0];
    const start = match.index;
    result += escapeHtml(text.slice(lastIndex, start));

    const trimmed = raw.replace(/[),.!?;:]+$/g, "");
    const trailing = raw.slice(trimmed.length);

    if (trimmed) {
      const href = /^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed;
      result += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(trimmed)}</a>`;
    } else {
      result += escapeHtml(raw);
    }

    result += escapeHtml(trailing);
    lastIndex = start + raw.length;
  }

  result += escapeHtml(text.slice(lastIndex));
  return result.replace(/\r?\n/g, "<br>");
}

function workCard(item) {
  const media = item.media_type === "video"
    ? `<video src="${escapeHtml(item.media_url)}" controls playsinline preload="metadata" aria-label="${escapeHtml(item.title)}"></video>`
    : `<button type="button" class="zoom-trigger" data-full="${escapeHtml(item.media_url)}" data-title="${escapeHtml(item.title)}" aria-label="View ${escapeHtml(item.title)} full size"><img src="${escapeHtml(item.media_url)}" alt="${escapeHtml(item.title)}" loading="lazy" /></button>`;
  const cls = "portfolio-card" + (item.wide ? " is-wide" : "") + (item.tall ? " is-tall" : "");
  return `<article class="${cls}"><div class="portfolio-media">${media}</div><div class="portfolio-caption"><small>${escapeHtml(item.category)}</small><h3>${escapeHtml(item.title)}</h3><p>${linkifyDescription(item.description || "")}</p></div></article>`;
}

function renderPortfolio(items) {
  const grid = $("#portfolioGrid");
  const all = [...featuredWork, ...items];
  const filtered = all.filter(item => activePortfolioFilter === "All" || item.category === activePortfolioFilter);
  if (!filtered.length) {
    grid.innerHTML = `<div class="portfolio-empty"><span>✳</span><h3>No published work in this category yet</h3><p>Check another discipline or return soon for new projects.</p></div>`;
    return;
  }
  grid.innerHTML = filtered.map(workCard).join("");
}

function testimonialDate(value) {
  return value ? new Date(value).toLocaleDateString("en-NG", { year: "numeric", month: "short" }) : "";
}
function renderPublicTestimonials(rows) {
  const grid = $("#testimonialGrid");
  if (!rows.length) {
    grid.innerHTML = `<div class="testimonial-empty"><p>Our client stories will appear here as reviews are approved.</p></div>`;
    return;
  }
  grid.innerHTML = rows.map(row => `
    <article class="testimonial-card">
      <div class="testimonial-stars" aria-label="${Number(row.rating)} out of 5 stars">${"★".repeat(Number(row.rating))}${"☆".repeat(5 - Number(row.rating))}</div>
      <blockquote>“${escapeHtml(row.review)}”</blockquote>
      <div class="testimonial-author"><div class="testimonial-avatar" aria-hidden="true">${escapeHtml(String(row.customer_name || "C").trim().charAt(0).toUpperCase())}</div><div><strong>${escapeHtml(row.customer_name)}</strong><small>${escapeHtml(row.service)}${row.created_at ? ` · ${escapeHtml(testimonialDate(row.created_at))}` : ""}</small></div></div>
    </article>`).join("");
}
async function loadPublicTestimonials() {
  try {
    const { data, error } = await supabase.from("testimonials")
      .select("customer_name,service,rating,review,created_at")
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(6);
    if (error) throw error;
    renderPublicTestimonials(data || []);
  } catch (error) {
    console.warn("Testimonials could not be loaded.", showError(error));
    $("#testimonialGrid").innerHTML = `<div class="testimonial-empty"><p>Client stories are temporarily unavailable. Please check back soon.</p></div>`;
  }
}
const testimonialForm = $("#testimonialForm");
testimonialForm?.addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const values = formValues(form);
  const feedback = $("#testimonialFeedback");
  const button = $('button[type="submit"]', form);
  if (form.elements.website?.value) {
    setFeedback(feedback, "Thank you. Your review has been received.", "success");
    form.reset();
    return;
  }
  button.disabled = true;
  setFeedback(feedback, "Submitting your review…");
  try {
    const { error } = await supabase.from("testimonials").insert({
      customer_name: String(values.customer_name || "").trim().slice(0, 80),
      service: String(values.service || "").trim().slice(0, 100),
      rating: Number(values.rating),
      review: String(values.review || "").trim().slice(0, 1000)
    });
    if (error) throw error;
    form.reset();
    setFeedback(feedback, "Thank you! Your review has been received and will appear after studio approval.", "success");
  } catch (error) {
    setFeedback(feedback, `We could not submit your review: ${showError(error)}`, "error");
  } finally {
    button.disabled = false;
  }
});

// Full-size image viewer
const lightbox = document.createElement("div");
lightbox.className = "lightbox hidden";
lightbox.innerHTML = `<button type="button" class="lightbox-close" aria-label="Close">×</button><img alt="" /><p></p>`;
document.body.appendChild(lightbox);
const closeLightbox = () => lightbox.classList.add("hidden");
lightbox.addEventListener("click", closeLightbox);
document.addEventListener("keydown", event => { if (event.key === "Escape") closeLightbox(); });
document.addEventListener("click", event => {
  const trigger = event.target.closest?.(".zoom-trigger");
  if (!trigger) return;
  lightbox.querySelector("img").src = trigger.dataset.full;
  lightbox.querySelector("img").alt = trigger.dataset.title;
  lightbox.querySelector("p").textContent = trigger.dataset.title;
  lightbox.classList.remove("hidden");
});

let publicPortfolio = [];
renderPortfolio([]);
async function loadPublicPortfolio() {
  try {
    const { data, error } = await supabase.from("portfolio_items").select("id,title,category,description,media_url,media_type,sort_order,created_at").eq("is_published", true).order("sort_order").order("created_at", { ascending: false });
    if (error) throw error;
    publicPortfolio = data || [];
    renderPortfolio(publicPortfolio);
  } catch (error) {
    console.warn("Portfolio could not be refreshed from Supabase; showing featured work.", showError(error));
    renderPortfolio([]);
  }
}
$$(".filter").forEach(button => button.addEventListener("click", () => {
  activePortfolioFilter = button.dataset.filter || "All";
  $$(".filter").forEach(b => b.classList.toggle("active", b === button));
  renderPortfolio(publicPortfolio);
}));

// Service cards can pre-select the matching quote service.
document.addEventListener("click", event => {
  const cardLink = event.target.closest("[data-service]");
  if (!cardLink) return;
  const wanted = cardLink.getAttribute("data-service");
  const select = $("#quoteForm [name=service]");
  if (select && wanted) {
    const exact = [...select.options].find(o => o.value === wanted || o.textContent === wanted);
    if (exact) select.value = exact.value;
  }
});

// Public forms insert only. They never select or return private enquiry/booking rows.
function formValues(form) { return Object.fromEntries(new FormData(form).entries()); }
function validatePayload(kind, payload) {
  const name = String(payload.customer_name || "").trim();
  const email = String(payload.email || "").trim();
  const phone = String(payload.phone || "").trim();
  if (name.length < 2 || name.length > 100) throw new Error("Please enter your name (2–100 characters).");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 255) throw new Error("Please enter a valid email address.");
  if (phone && (phone.length > 30 || !/^[0-9+()\-\s]+$/.test(phone))) throw new Error("Please check the phone number format.");
  if (kind !== "contact" && !SERVICE_DETAILS.some(s => s.title === payload.service)) throw new Error("Please select one of the six studio services.");
  if (kind === "quote" && String(payload.project_details || "").trim().length < 20) throw new Error("Please add at least 20 characters about your project.");
  if (kind === "booking") {
    if (phone.length < 7) throw new Error("Please enter a phone number with at least 7 characters.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(payload.requested_date || "") || payload.requested_date < localToday()) throw new Error("Please choose today or a future date.");
  }
  if (kind === "contact" && String(payload.message || "").trim().length < 10) throw new Error("Please write a message of at least 10 characters.");
}
async function submitPublicForm(form, table, kind) {
  const feedback = $(".form-feedback", form);
  const submit = $("button[type=submit]", form);
  if (!form.reportValidity()) return;
  const payload = formValues(form);
  try {
    validatePayload(kind, payload);
    submit.disabled = true;
    setFeedback(feedback, "Sending securely…");
    if (kind === "quote") payload.status = "new";
    if (kind === "contact") payload.status = "new";
    if (kind === "booking") payload.status = "pending";
    const { error } = await supabase.from(table).insert(payload);
    if (error) throw error;
    form.reset();
    if (kind === "booking") $("#bookingForm [name=requested_date]").setAttribute("min", localToday());
    setFeedback(feedback,
      kind === "booking" ? "Booking request received. It is pending until the studio confirms availability." :
      kind === "quote" ? "Quote request received. Thank you. The studio will review your brief." :
      "Message sent. Thank you for reaching out.", "success");
  } catch (error) {
    setFeedback(feedback, showError(error), "error");
  } finally {
    submit.disabled = false;
  }
}
$("#quoteForm").addEventListener("submit", e => { e.preventDefault(); submitPublicForm(e.currentTarget, "quote_requests", "quote"); });
$("#bookingForm").addEventListener("submit", e => { e.preventDefault(); submitPublicForm(e.currentTarget, "booking_requests", "booking"); });
$("#contactForm").addEventListener("submit", e => { e.preventDefault(); submitPublicForm(e.currentTarget, "contact_messages", "contact"); });

// Live updates for owner dashboard notifications.
function stopDashboardRealtime() {
  if (realtimeRefreshTimer) clearTimeout(realtimeRefreshTimer);
  realtimeRefreshTimer = null;

  if (dashboardRealtimeChannel) {
    supabase.removeChannel(dashboardRealtimeChannel);
    dashboardRealtimeChannel = null;
  }
}

function scheduleDashboardRefresh(tab) {
  if (!currentOwner) return;

  if (realtimeRefreshTimer) clearTimeout(realtimeRefreshTimer);

  realtimeRefreshTimer = setTimeout(async () => {
    realtimeRefreshTimer = null;
    try {
      if (currentAdminTab === tab) {
        await loadAdminTab(tab);
      } else {
        await refreshDashboardCounts();
      }
    } catch (error) {
      console.warn("Realtime dashboard refresh failed:", error);
    }
  }, 500);
}

function startDashboardRealtime() {
  if (!currentOwner) return;

  stopDashboardRealtime();

  dashboardRealtimeChannel = supabase
    .channel("oluchi-owner-dashboard-live")
    .on("postgres_changes", {
      event: "*", schema: "public", table: "booking_requests"
    }, () => scheduleDashboardRefresh("bookings"))
    .on("postgres_changes", {
      event: "*", schema: "public", table: "quote_requests"
    }, () => scheduleDashboardRefresh("quotes"))
    .on("postgres_changes", {
      event: "*", schema: "public", table: "contact_messages"
    }, () => scheduleDashboardRefresh("messages"))
    .on("postgres_changes", {
      event: "*", schema: "public", table: "testimonials"
    }, () => scheduleDashboardRefresh("reviews"))
    .subscribe(status => {
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        console.warn("Dashboard Realtime connection status:", status);
      }
    });
}

// Private owner area. The auth UID must exist in admin_users before any admin table is read.
function showOwnerLogin() {
  $("#ownerLoginPanel").classList.remove("hidden");
  $("#ownerArea").classList.add("hidden");
  currentOwner = null;
  stopDashboardRealtime();
  if (notificationTimer) clearInterval(notificationTimer);
  notificationTimer = null;
}
function showOwnerMessage(message, kind = "") { setFeedback($("#authFeedback"), message, kind); }
async function verifyOwner(user) {
  currentOwner = user;
  $("#ownerLoginPanel").classList.add("hidden");
  $("#ownerArea").classList.remove("hidden");
  $("#ownerEmail").textContent = "MKPONGKE AKPAN (Amin)";
  $("#ownerNotAdmin").classList.add("hidden");
  $("#ownerDashboard").classList.add("hidden");
  try {
    const { data, error } = await supabase.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
    if (error) throw error;
    if (!data) {
      const sql = `insert into public.admin_users (user_id) values ('${user.id}');`;
      $("#ownerSql").textContent = sql;
      $("#ownerNotAdmin").classList.remove("hidden");
      return;
    }
    $("#ownerDashboard").classList.remove("hidden");
    showAdminHome();
    startDashboardRealtime();
    await refreshDashboardCounts();
    if (notificationTimer) clearInterval(notificationTimer);
    notificationTimer = setInterval(refreshDashboardCounts, 30000);
    showAdminHome();
  } catch (error) {
    $("#ownerNotAdmin").classList.remove("hidden");
    $("#ownerNotAdmin h3").textContent = "Could not verify owner access.";
    $("#ownerNotAdmin p").textContent = showError(error);
  }
}

$("#ownerAuthForm").addEventListener("submit", async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const values = formValues(form);
  const button = $("#authSubmit");
  button.disabled = true;
  showOwnerMessage(creatingAccount ? "Creating account…" : "Signing in…");
  try {
    const result = creatingAccount
      ? await supabase.auth.signUp({ email: values.email, password: values.password })
      : await supabase.auth.signInWithPassword({ email: values.email, password: values.password });
    if (result.error) throw result.error;
    if (creatingAccount && !result.data.session) {
      showOwnerMessage("Account created. Check the email inbox for confirmation, then sign in here.", "success");
    } else if (result.data.user) {
      await verifyOwner(result.data.user);
      showOwnerMessage("Signed in. Checking owner permissions…", "success");
    }
  } catch (error) {
    showOwnerMessage(showError(error), "error");
  } finally {
    button.disabled = false;
  }
});
$("#createAccount").addEventListener("click", () => {
  creatingAccount = !creatingAccount;
  $("#authSubmit").innerHTML = creatingAccount ? "Create account <span>↗</span>" : "Sign in <span>↗</span>";
  $("#createAccount").textContent = creatingAccount ? "Back to sign in" : "Create owner account";
  $("#ownerAuthForm [name=password]").setAttribute("autocomplete", creatingAccount ? "new-password" : "current-password");
  showOwnerMessage(creatingAccount ? "Create your account first. Account creation does not grant owner access." : "");
});
$("#signOut").addEventListener("click", async () => {
  await supabase.auth.signOut();
  showOwnerLogin();
  showOwnerMessage("You have signed out.", "success");
});
$("#copyOwnerSql").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("#ownerSql").textContent); $("#copyOwnerSql").textContent = "Copied"; }
  catch { $("#copyOwnerSql").textContent = "Select and copy the SQL above"; }
});
supabase.auth.onAuthStateChange((_event, session) => {
  queueMicrotask(() => session?.user ? verifyOwner(session.user) : showOwnerLogin());
});

// Owner dashboard rendering and actions. These functions are called only after admin_users verification.
function setDashboardLoading() { $("#dashboardContent").innerHTML = `<div class="dash-empty">Loading private studio data…</div>`; }
function emptyDash(message) { return `<div class="dash-empty">${escapeHtml(message)}</div>`; }

function lagosDateKey(value = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(value);
  const part = type => parts.find(item => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}
function lagosDateOffset(dayOffset) {
  const [year, month, day] = lagosDateKey().split("-").map(Number);
  return lagosDateKey(new Date(Date.UTC(year, month - 1, day + dayOffset, 12)));
}
function renderVisitorAnalytics(rows) {
  const today = lagosDateKey();
  const days = Array.from({ length: 30 }, (_, index) => lagosDateOffset(index - 29));
  const daily = new Map(days.map(day => [day, { visitors: new Set(), views: 0 }]));
  const pageViews = new Map();
  rows.forEach(row => {
    const day = lagosDateKey(new Date(row.visited_at));
    if (daily.has(day)) {
      daily.get(day).visitors.add(row.visitor_id);
      daily.get(day).views += 1;
    }
    const path = row.page_path || "/";
    pageViews.set(path, (pageViews.get(path) || 0) + 1);
  });
  const todayData = daily.get(today) || { visitors: new Set(), views: 0 };
  const last7 = days.slice(-7);
  const last7Visitors = new Set();
  last7.forEach(day => daily.get(day)?.visitors.forEach(id => last7Visitors.add(id)));
  const last30Visitors = new Set();
  days.forEach(day => daily.get(day)?.visitors.forEach(id => last30Visitors.add(id)));
  const chartMax = Math.max(1, ...last7.map(day => daily.get(day)?.visitors.size || 0));
  const chart = last7.map(day => {
    const count = daily.get(day)?.visitors.size || 0;
    const height = count ? Math.max(8, Math.round(count / chartMax * 100)) : 3;
    const label = new Date(`${day}T12:00:00+01:00`).toLocaleDateString("en-NG", {
      timeZone: "Africa/Lagos", weekday: "short"
    });
    return `<div class="visitor-chart-day"><span class="visitor-chart-count">${count}</span><span class="visitor-bar-wrap"><span class="visitor-bar" style="height:${height}%"></span></span><span class="visitor-chart-label">${label}</span></div>`;
  }).join("");
  const history = [...days].reverse().map(day => {
    const data = daily.get(day);
    const label = new Date(`${day}T12:00:00+01:00`).toLocaleDateString("en-NG", {
      timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short"
    });
    return `<tr><td>${label}</td><td>${data?.visitors.size || 0}</td><td>${data?.views || 0}</td></tr>`;
  }).join("");
  const topPages = [...pageViews.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5);
  const pageList = topPages.length
    ? topPages.map(([path, count]) => `<div class="visitor-page-row"><code>${escapeHtml(path)}</code><strong>${count}</strong></div>`).join("")
    : '<p class="dash-meta">No page views recorded yet.</p>';
  $("#dashboardContent").innerHTML = `
    <div class="visitor-heading"><div><h3>Website visitors</h3><p class="dash-meta">Anonymous browser counts · West Africa Time (WAT)</p></div><button type="button" class="dash-refresh" id="refreshAnalytics">Refresh data ↻</button></div>
    <div class="visitor-stat-grid">
      <article class="visitor-stat"><span>Today's visitors</span><strong>${todayData.visitors.size}</strong></article>
      <article class="visitor-stat"><span>Today's page views</span><strong>${todayData.views}</strong></article>
      <article class="visitor-stat"><span>Unique visitors · 7 days</span><strong>${last7Visitors.size}</strong></article>
      <article class="visitor-stat"><span>Unique visitors · 30 days</span><strong>${last30Visitors.size}</strong></article>
    </div>
    <section class="visitor-chart-panel"><div class="visitor-section-heading"><h4>Daily visitors</h4><span>Last 7 days</span></div><div class="visitor-chart">${chart}</div></section>
    <section class="visitor-lower-grid">
      <div class="visitor-history"><div class="visitor-section-heading"><h4>Daily report</h4><span>Last 30 days</span></div><div class="visitor-table-wrap"><table class="visitor-table"><thead><tr><th>Date</th><th>Visitors</th><th>Views</th></tr></thead><tbody>${history}</tbody></table></div></div>
      <div class="visitor-pages"><div class="visitor-section-heading"><h4>Popular pages</h4><span>Last 30 days</span></div>${pageList}</div>
    </section>
    <p class="visitor-footnote">A visitor is counted by an anonymous browser ID. One browser can represent more than one person, and visitors who clear browser storage or use another device may be counted again. Tracking starts when this feature is published; earlier visits are not available.</p>`;
  $("#refreshAnalytics")?.addEventListener("click", loadVisitorAnalytics);
}
async function loadVisitorAnalytics() {
  if (!currentOwner) return;
  setDashboardLoading();
  const since = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
  const { data, error } = await supabase.from("site_visits")
    .select("visitor_id,visited_at,page_path")
    .gte("visited_at", since.toISOString())
    .order("visited_at", { ascending: false })
    .limit(10000);
  if (error) {
    $("#dashboardContent").innerHTML = emptyDash(`Could not load visitor analytics: ${showError(error)}`);
    return;
  }
  renderVisitorAnalytics(data || []);
}

function renderRequestList(rows, kind) {
  if (!rows.length) return emptyDash(kind === "bookings" ? "No booking requests yet." : kind === "quotes" ? "No quote requests yet." : "No contact messages yet.");
  return `<div class="dash-list">${rows.map(row => {
    const detail = row.project_details || row.message || "";
    const label = kind === "bookings" ? row.service : (row.service || row.subject || "Enquiry");
    const actionButtons = kind === "bookings"
      ? `<button data-action="booking-status" data-id="${escapeHtml(row.id)}" data-status="approved">Approve</button><button data-action="booking-status" data-id="${escapeHtml(row.id)}" data-status="declined">Decline</button>`
      : `<select data-action="enquiry-status" data-table="${kind === "quotes" ? "quote_requests" : "contact_messages"}" data-id="${escapeHtml(row.id)}"><option value="new" ${row.status === "new" ? "selected" : ""}>New</option><option value="in_progress" ${row.status === "in_progress" ? "selected" : ""}>In progress</option><option value="done" ${row.status === "done" ? "selected" : ""}>Done</option></select>`;
    return `<article class="dash-item"><div class="dash-item-head"><div><h4>${escapeHtml(row.customer_name || "Request")}</h4><p class="dash-meta"><a href="${mailLink(row.email)}">${escapeHtml(row.email)}</a>${row.phone ? ` · ${escapeHtml(row.phone)}` : ""}</p></div><span class="dash-status">${escapeHtml(row.status || "new")}</span></div><p class="dash-meta">${escapeHtml(label || "")} · ${escapeHtml(row.requested_date || dateLabel(row.created_at))}</p><p class="dash-body">${escapeHtml(detail)}</p><div class="dash-actions">${actionButtons}<button class="danger" data-action="delete-row" data-table="${kind === "bookings" ? "booking_requests" : kind === "quotes" ? "quote_requests" : "contact_messages"}" data-id="${escapeHtml(row.id)}">Delete</button><span class="dash-meta">${escapeHtml(dateLabel(row.created_at))}</span></div></article>`;
  }).join("")}</div>`;
}
async function refreshDashboardCounts() {
  if (!currentOwner) return;
  const checks = [
    ["bookings", "booking_requests", "pending"],
    ["quotes", "quote_requests", "new"],
    ["messages", "contact_messages", "new"],
    ["reviews", "testimonials", "pending"]
  ];
  const results = await Promise.all(checks.map(async ([tab, table, status]) => ({
    tab,
    result: await supabase.from(table).select("id", { count: "exact", head: true }).eq("status", status)
  })));
  results.forEach(({ tab, result }) => {
    if (result.error) {
      console.warn("Could not refresh " + tab + " notification count:", result.error);
      return;
    }
    const button = $(`.dashboard-tabs button[data-tab="${tab}"]`);
    if (!button) return;
    let badge = button.querySelector(".tab-count");
    if (!badge) {
      badge = document.createElement("span");
      badge.className = "tab-count";
      button.appendChild(badge);
    }
    badge.textContent = String(result.count || 0);
    badge.hidden = !result.count;
    button.setAttribute("aria-label", button.textContent.trim() + (result.count ? `, ${result.count} new` : ""));
  });
}

function showAdminHome() {
  currentAdminTab = "home";
  $("#dashboardHome")?.classList.remove("hidden");
  $("#dashboardPage")?.classList.add("hidden");
}
$("#dashboardHome")?.addEventListener("click", event => {
  const card = event.target.closest("[data-open-tab]");
  if (!card || !currentOwner) return;
  const tab = card.dataset.openTab;
  const legacyTab = $(`.dashboard-tabs button[data-tab="${tab}"]`);
  const titles = { portfolio: "Portfolio", services: "Services", bookings: "Bookings", quotes: "Quote requests", messages: "Messages", reviews: "Testimonials", visitors: "Website visitors" };
  $("#dashboardHome").classList.add("hidden");
  $("#dashboardPage").classList.remove("hidden");
  $("#dashboardPageTitle").textContent = titles[tab] || "Management";
  $("#dashboardPageSubtitle").textContent = "Manage this section of your studio website.";
  loadAdminTab(tab);
});
$("#backToDashboard")?.addEventListener("click", showAdminHome);
async function loadAdminTab(tab) {
  if (!currentOwner) return;
  currentAdminTab = tab;
  $("#dashboardHome")?.classList.add("hidden");
  $("#dashboardPage")?.classList.remove("hidden");
  await refreshDashboardCounts();
  setDashboardLoading();
  try {
    if (tab === "visitors") { await loadVisitorAnalytics(); return; }
    if (tab === "reviews") {
      const { data, error } = await supabase.from("testimonials").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      renderTestimonialsAdmin(data || []);
      return;
    }
    if (tab === "bookings" || tab === "quotes" || tab === "messages") {
      const table = tab === "bookings" ? "booking_requests" : tab === "quotes" ? "quote_requests" : "contact_messages";
      const { data, error } = await supabase.from(table).select("*").order("created_at", { ascending: false });
      if (error) throw error;
      $("#dashboardContent").innerHTML = renderRequestList(data || [], tab);
      return;
    }
    if (tab === "portfolio") {
      const { data, error } = await supabase.from("portfolio_items").select("*").order("sort_order").order("created_at", { ascending: false });
      if (error) throw error;
      renderPortfolioAdmin(data || []);
      return;
    }
    if (tab === "services") {
      const { data, error } = await supabase.from("services").select("*").order("sort_order");
      if (error) throw error;
      serviceRows = data || [];
      renderServicesAdmin(serviceRows);
    }
  } catch (error) {
    $("#dashboardContent").innerHTML = emptyDash(`Could not load this section: ${showError(error)}`);
  }
}


function renderTestimonialsAdmin(rows) {
  const cards = rows.length ? rows.map(row => `
    <article class="dash-item testimonial-admin-item">
      <div class="dash-item-head"><div><h4>${escapeHtml(row.customer_name)}</h4><p class="dash-meta">${escapeHtml(row.service)} · ${"★".repeat(Number(row.rating))}${"☆".repeat(5 - Number(row.rating))}</p></div><span class="dash-status">${escapeHtml(row.status)}</span></div>
      <p class="dash-body">${escapeHtml(row.review)}</p>
      <div class="dash-actions"><label class="review-status-label">Status
        <select data-action="testimonial-status" data-id="${escapeHtml(row.id)}">
          <option value="pending" ${row.status === "pending" ? "selected" : ""}>Pending</option>
          <option value="published" ${row.status === "published" ? "selected" : ""}>Published</option>
          <option value="hidden" ${row.status === "hidden" ? "selected" : ""}>Hidden</option>
        </select></label>
        <button class="danger" data-action="testimonial-delete" data-id="${escapeHtml(row.id)}">Delete</button>
        <span class="dash-meta">${escapeHtml(dateLabel(row.created_at))}</span>
      </div>
    </article>`).join("") : emptyDash("No reviews have been submitted yet.");
  const pending = rows.filter(row => row.status === "pending").length;
  $("#dashboardContent").innerHTML = `
    <div class="visitor-heading"><div><h3>Client reviews</h3><p class="dash-meta">${pending} awaiting approval · Only published reviews appear publicly</p></div><button type="button" class="dash-refresh" id="refreshTestimonials">Refresh ↻</button></div>
    <div class="dash-list">${cards}</div>`;
  $("#refreshTestimonials")?.addEventListener("click", () => loadAdminTab("reviews"));
}

const PORTFOLIO_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const PORTFOLIO_TARGET_UPLOAD_BYTES = Math.floor(PORTFOLIO_MAX_UPLOAD_BYTES * 0.9);

function formatFileSize(bytes) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${(bytes / 1024).toFixed(0)} KB`;
}

async function trimVideoToFit(file) {
  if (!("MediaRecorder" in window) || !("MediaStream" in window)) {
    throw new Error("Automatic video trimming is not supported by this browser. Please try Chrome on Android or upload a smaller video.");
  }

  const video = document.createElement("video");
  const objectUrl = URL.createObjectURL(file);
  let sourceStream = null;
  let outputStream = null;
  let audioContext = null;

  try {
    video.preload = "auto";
    video.playsInline = true;
    video.muted = false;
    video.volume = 1;
    video.src = objectUrl;
    video.style.position = "fixed";
    video.style.left = "-10000px";
    video.style.top = "0";
    video.style.width = "2px";
    video.style.height = "2px";
    document.body.appendChild(video);

    await new Promise((resolve, reject) => {
      if (video.readyState >= 1 && Number.isFinite(video.duration)) return resolve();
      video.addEventListener("loadedmetadata", resolve, { once: true });
      video.addEventListener("error", () => reject(new Error("This video could not be opened for trimming. Try an MP4 or WebM video.")), { once: true });
      video.load();
    });

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration < 1) {
      throw new Error("The video duration could not be read, so it cannot be trimmed automatically.");
    }

    const capture = typeof video.captureStream === "function"
      ? video.captureStream()
      : typeof video.mozCaptureStream === "function" ? video.mozCaptureStream() : null;
    if (!capture || !capture.getVideoTracks().length) {
      throw new Error("This browser cannot process this video format. Please try Chrome on Android or upload a smaller video.");
    }
    sourceStream = capture;

    const videoTracks = capture.getVideoTracks();
    let audioTracks = [];
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioContext = new AudioContextClass();
      const audioSource = audioContext.createMediaElementSource(video);
      const audioDestination = audioContext.createMediaStreamDestination();
      audioSource.connect(audioDestination);
      audioTracks = audioDestination.stream.getAudioTracks();
      await audioContext.resume();
    } else {
      audioTracks = capture.getAudioTracks();
    }

    outputStream = new MediaStream([...videoTracks, ...audioTracks]);

    const mimeCandidates = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm"
    ];
    const mimeType = mimeCandidates.find(type => MediaRecorder.isTypeSupported(type));
    if (!mimeType) {
      throw new Error("This browser cannot create a trimmed WebM video. Please try the latest Chrome browser.");
    }

    const audioBitrate = 128000;
    const sourceBitrate = (file.size * 8) / duration;
    const videoBitrate = Math.max(500000, Math.min(16000000, Math.round((sourceBitrate - audioBitrate) * 0.9)));
    const recorderOptions = { mimeType, videoBitsPerSecond: videoBitrate, audioBitsPerSecond: audioBitrate };
    let targetDuration = Math.min(
      duration - 0.25,
      (PORTFOLIO_TARGET_UPLOAD_BYTES * 8) / (videoBitrate + audioBitrate)
    );
    targetDuration = Math.max(1, targetDuration);

    const recordSegment = seconds => new Promise((resolve, reject) => {
      const chunks = [];
      const recorder = new MediaRecorder(outputStream, recorderOptions);
      let timeoutId = null;
      let settled = false;

      const finish = blob => {
        if (settled) return;
        settled = true;
        if (timeoutId) clearTimeout(timeoutId);
        video.removeEventListener("timeupdate", checkTime);
        video.removeEventListener("ended", stopRecording);
        resolve(blob);
      };
      const fail = error => {
        if (settled) return;
        settled = true;
        if (timeoutId) clearTimeout(timeoutId);
        video.removeEventListener("timeupdate", checkTime);
        video.removeEventListener("ended", stopRecording);
        reject(error);
      };
      const stopRecording = () => {
        if (recorder.state !== "inactive") {
          try { recorder.stop(); } catch (error) { fail(error); }
        }
      };
      const checkTime = () => {
        if (video.currentTime >= seconds) stopRecording();
      };

      recorder.ondataavailable = event => {
        if (event.data?.size) chunks.push(event.data);
      };
      recorder.onerror = event => fail(event.error || new Error("Video trimming failed."));
      recorder.onstop = () => finish(new Blob(chunks, { type: recorder.mimeType || mimeType }));

      try {
        recorder.start(250);
        video.addEventListener("timeupdate", checkTime);
        video.addEventListener("ended", stopRecording);
        timeoutId = setTimeout(() => {
          if (video.currentTime < seconds - 0.5) {
            stopRecording();
            fail(new Error("Video processing took too long. Please try a shorter video."));
          } else {
            stopRecording();
          }
        }, Math.ceil(seconds * 2500) + 15000);
        video.play().catch(error => {
          stopRecording();
          fail(new Error(`The video could not be played for trimming: ${error.message || "playback was blocked"}`));
        });
      } catch (error) {
        fail(error);
      }
    });

    let trimmedBlob = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      video.pause();
      if (video.currentTime > 0.05) {
        await new Promise(resolve => {
          video.addEventListener("seeked", resolve, { once: true });
          video.currentTime = 0;
          setTimeout(resolve, 1500);
        });
      } else {
        video.currentTime = 0;
      }

      trimmedBlob = await recordSegment(targetDuration);
      if (trimmedBlob.size > 0 && trimmedBlob.size <= PORTFOLIO_MAX_UPLOAD_BYTES) break;

      if (attempt === 2 || !trimmedBlob.size) {
        throw new Error("The trimmed copy is still above the 50 MB limit. Please choose a shorter video.");
      }
      targetDuration = Math.max(1, targetDuration * (PORTFOLIO_TARGET_UPLOAD_BYTES / trimmedBlob.size) * 0.9);
    }

    if (!trimmedBlob || trimmedBlob.size > PORTFOLIO_MAX_UPLOAD_BYTES) {
      throw new Error("The trimmed copy could not be reduced below 50 MB. Please choose a shorter video.");
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "video";
    return new File([trimmedBlob], `${baseName}-trimmed.webm`, {
      type: "video/webm",
      lastModified: Date.now()
    });
  } finally {
    video.pause();
    outputStream?.getTracks().forEach(track => track.stop());
    sourceStream?.getTracks().forEach(track => track.stop());
    if (audioContext && audioContext.state !== "closed") {
      try { await audioContext.close(); } catch {}
    }
    URL.revokeObjectURL(objectUrl);
    video.remove();
  }
}

function renderPortfolioAdmin(items) {
  const categoryOptions = item => PORTFOLIO_CATEGORIES.map(cat =>
    `<option value="${escapeHtml(cat)}" ${item.category === cat ? "selected" : ""}>${escapeHtml(cat)}</option>`
  ).join("");
  const cards = items.length ? items.map(item => `
    <article class="dash-item">
      <div class="dash-item-head"><div><h4>${escapeHtml(item.title)}</h4><p class="dash-meta">${escapeHtml(item.category)} · ${escapeHtml(item.media_type)}</p></div><span class="dash-status">${item.is_published ? "Published" : "Draft"}</span></div>
      <p class="dash-body">${escapeHtml(item.description || "")}</p>
      <div class="dash-actions">
        <button type="button" class="button button-outline" data-action="portfolio-edit" data-id="${escapeHtml(item.id)}">Edit</button>
        <label><input type="checkbox" data-action="portfolio-publish" data-id="${escapeHtml(item.id)}" ${item.is_published ? "checked" : ""}/> Published</label>
        <button type="button" data-action="portfolio-delete" data-id="${escapeHtml(item.id)}" data-url="${escapeHtml(item.media_url)}" class="danger">Delete</button>
      </div>
      <form class="dash-form portfolio-edit-form hidden" data-id="${escapeHtml(item.id)}">
        <label>Title<input name="title" required maxlength="150" value="${escapeHtml(item.title)}" /></label>
        <label>Category<select name="category" required>${categoryOptions(item)}</select></label>
        <label class="full">Description<textarea name="description" rows="3" maxlength="1000">${escapeHtml(item.description || "")}</textarea></label>
        <div class="portfolio-media-edit full"><p class="dash-meta">Current media · ${escapeHtml(item.media_type || "image")}</p><a class="portfolio-current-media" href="${escapeHtml(item.media_url)}" target="_blank" rel="noopener noreferrer">Open current image/video ↗</a><label class="full">Replace image or video<input name="replace_media" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" /></label><small>Optional: choose a new file to replace the current media. Maximum 50 MB. Oversized videos can be trimmed after confirmation.</small><input name="media_url" type="hidden" required value="${escapeHtml(item.media_url)}" /></div>
        <div class="dash-actions"><button class="button button-gold" type="submit">Save changes</button><button class="button button-outline" type="button" data-action="portfolio-edit" data-id="${escapeHtml(item.id)}">Cancel</button></div>
      </form>
    </article>`).join("") : emptyDash("No portfolio items yet. Upload your first piece.");
  $("#dashboardContent").innerHTML = `
    <form class="dash-form" id="portfolioUploadForm">
      <label>Title<input name="title" required maxlength="150" /></label>
      <label>Category<select name="category">${PORTFOLIO_CATEGORIES.map(cat => `<option>${escapeHtml(cat)}</option>`).join("")}</select></label>
      <label class="full">Description<textarea name="description" rows="2" maxlength="1000"></textarea></label>
      <label class="full">Image or video (max 50 MB). Oversized videos can be trimmed after confirmation.<input name="media" type="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" multiple required /></label>
      <label><span>Publish immediately</span><input name="publish" type="checkbox" /></label>
      <button class="button button-gold" type="submit">Upload work ↗</button>
    </form><div class="dash-list">${cards}</div>`;
  $("#portfolioUploadForm").addEventListener("submit", uploadPortfolio);
  $$(".portfolio-edit-form").forEach(form => form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentOwner) return;
    const values = formValues(form);
    const submit = $('button[type="submit"]', form);
    let uploadedPath = null;
    submit.disabled = true;
    submit.textContent = "Saving…";
    try {
      const payload = {
        title: String(values.title || "").trim().slice(0, 150),
        category: String(values.category || "").trim(),
        description: String(values.description || "").trim().slice(0, 1000),
        media_url: String(values.media_url || "").trim()
      };
      if (!payload.title || !payload.media_url) throw new Error("Please enter a title.");
      let file = form.elements.replace_media.files[0] || null;
      const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm"];
      if (file && !allowed.includes(file.type)) throw new Error("Choose a supported image or video file.");
      if (file && file.size > PORTFOLIO_MAX_UPLOAD_BYTES) {
        if (!file.type.startsWith("video/")) throw new Error("Images must be 50 MB or smaller.");
        if (!confirm(`This video is ${formatFileSize(file.size)}, above the 50 MB limit. Trim it from the end to fit? The original file will not be changed.`)) throw new Error("Media replacement cancelled.");
        submit.textContent = "Trimming video…";
        file = await trimVideoToFit(file);
      }
      if (file) {
        submit.textContent = "Uploading media…";
        const ext = file.type.startsWith("video/webm") ? "webm" : file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
        const folder = file.type.startsWith("video/") ? "videos" : "images";
        uploadedPath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${ext}`;
        const { error: uploadError } = await supabase.storage.from("portfolio").upload(uploadedPath, file, { contentType: file.type, upsert: false });
        if (uploadError) throw uploadError;
        payload.media_url = supabase.storage.from("portfolio").getPublicUrl(uploadedPath).data.publicUrl;
        payload.media_type = file.type.startsWith("video/") ? "video" : "image";
      }
      submit.textContent = "Saving changes…";
      const { error } = await supabase.from("portfolio_items").update(payload).eq("id", form.dataset.id);
      if (error) throw error;
      if (file) {
        const oldUrl = String(values.media_url || "");
        const marker = "/object/public/portfolio/";
        const offset = oldUrl.indexOf(marker);
        if (offset >= 0) {
          const oldPath = decodeURIComponent(oldUrl.slice(offset + marker.length));
          if (oldPath && oldPath !== uploadedPath) {
            const { error: removeError } = await supabase.storage.from("portfolio").remove([oldPath]);
            if (removeError) console.warn("Replacement saved, but old media cleanup failed:", showError(removeError));
          }
        }
      }
      await loadAdminTab("portfolio");
      await loadPublicPortfolio();
    } catch (error) {
      if (uploadedPath) await supabase.storage.from("portfolio").remove([uploadedPath]).catch(() => {});
      alert(`Could not save portfolio changes: ${showError(error)}`);
      submit.disabled = false;
      submit.textContent = "Save changes";
    }
  }));
}

async function uploadPortfolio(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = formValues(form);
  const button = $("button[type=submit]", form);
  if (!values.title || !values.title.trim()) {
    alert("Please enter a title.");
    return;
  }
  // MULTIPLE_PORTFOLIO_IMAGE_UPLOAD_V1
  const selectedFiles = [...form.elements.media.files];

  if (selectedFiles.length > 1) {
    const allowedImages = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    if (selectedFiles.some(f => !allowedImages.includes(f.type))) {
      alert("When uploading several files together, choose images only. Upload videos one at a time.");
      return;
    }

    if (selectedFiles.some(f => f.size > PORTFOLIO_MAX_UPLOAD_BYTES)) {
      alert("Each image must be 50 MB or smaller.");
      return;
    }

    button.disabled = true;
    let uploaded = 0;
    const failed = [];

    try {
      for (const [i, image] of selectedFiles.entries()) {
        button.textContent = `Uploading ${i + 1} of ${selectedFiles.length}…`;

        let path = null;

        try {
          const extension = image.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
          path = `images/${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${extension}`;

          const { error: uploadError } = await supabase.storage
            .from("portfolio")
            .upload(path, image, { contentType: image.type, upsert: false });

          if (uploadError) throw uploadError;

          const publicUrl = supabase.storage.from("portfolio").getPublicUrl(path).data.publicUrl;

          const { error: insertError } = await supabase.from("portfolio_items").insert({
            title: values.title.trim().slice(0, 150),
            category: values.category,
            description: String(values.description || "").trim().slice(0, 1000),
            media_url: publicUrl,
            media_type: "image",
            is_published: form.elements.publish.checked,
            sort_order: 0
          });

          if (insertError) throw insertError;
          uploaded++;
        } catch (error) {
          if (path) {
            await supabase.storage.from("portfolio").remove([path]).catch(() => {});
          }
          failed.push(`${image.name}: ${showError(error)}`);
        }
      }

      if (uploaded > 0) {
        await loadAdminTab("portfolio");
        await loadPublicPortfolio();
      }

      alert(
        `Uploaded successfully: ${uploaded} of ${selectedFiles.length} images.` +
        (failed.length ? `\n\nFailed:\n${failed.join("\n")}` : "")
      );
    } catch (error) {
      alert(`Upload problem: ${showError(error)}`);
    } finally {
      button.disabled = false;
      button.textContent = "Upload work ↗";
    }

    return;
  }

  const originalFile = form.elements.media.files[0];
  if (!originalFile) return;
  const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif", "video/mp4", "video/webm"];
  if (!allowed.includes(originalFile.type)) { alert("Choose a supported image or video file."); return; }

  let file = originalFile;
  if (file.size > PORTFOLIO_MAX_UPLOAD_BYTES) {
    if (!file.type.startsWith("video/")) {
      alert("Images must be 50 MB or smaller. Only videos can be trimmed automatically.");
      return;
    }
    const approved = confirm(
      `This video is ${formatFileSize(file.size)}, above the 50 MB upload limit.\n\nTrim it from the end and create an optimized WebM copy that fits the limit? The original file will not be changed.\n\nContinue?`
    );
    if (!approved) return;

    button.disabled = true;
    button.textContent = "Trimming video…";
    try {
      file = await trimVideoToFit(file);
      if (file.size > PORTFOLIO_MAX_UPLOAD_BYTES) {
        throw new Error("The trimmed video is still larger than 50 MB. Please choose a shorter video.");
      }
    } catch (error) {
      alert(`Could not trim the video: ${showError(error)}`);
      button.disabled = false;
      button.textContent = "Upload work ↗";
      return;
    }
  }

  button.disabled = true;
  button.textContent = "Uploading…";
  try {
    const extension = file.type.startsWith("video/webm")
      ? "webm"
      : file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
    const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}.${extension}`;
    const storageFolder = file.type.startsWith("video/") ? "videos" : "images";
    const path = `${storageFolder}/${safeName}`;
    const { error: uploadError } = await supabase.storage.from("portfolio").upload(path, file, { contentType: file.type, upsert: false });
    if (uploadError) throw uploadError;
    const publicUrl = supabase.storage.from("portfolio").getPublicUrl(path).data.publicUrl;
    const { error: insertError } = await supabase.from("portfolio_items").insert({
      title: values.title.trim().slice(0, 150), category: values.category,
      description: String(values.description || "").trim().slice(0, 1000),
      media_url: publicUrl, media_type: file.type.startsWith("video/") ? "video" : "image",
      is_published: form.elements.publish.checked, sort_order: 0
    });
    if (insertError) {
      await supabase.storage.from("portfolio").remove([path]);
      throw insertError;
    }
    await loadAdminTab("portfolio");
    await loadPublicPortfolio();
  } catch (error) {
    alert(`Upload failed: ${showError(error)}`);
  } finally {
    button.disabled = false;
    button.textContent = "Upload work ↗";
  }
}

function renderServicesAdmin(rows) {
  const fixedRows = SERVICE_DETAILS.map((service, index) => {
    const row = rows.find(item => String(item.title || "").toLowerCase() === service.title.toLowerCase());
    return { service, row, index };
  });
  $("#dashboardContent").innerHTML = `<p class="dash-meta">The studio offer is fixed to these six services. You can refine descriptions, but service names and the six-service list stay consistent with the public website.</p>${fixedRows.map(({ service, row, index }) => `
    <form class="service-admin-row" data-service-id="${escapeHtml(row?.id || "")}">
      <strong>${String(index + 1).padStart(2, "0")} / ${escapeHtml(service.title)}</strong>
      <input name="description" value="${escapeHtml(row?.description || service.desc)}" aria-label="Description for ${escapeHtml(service.title)}" maxlength="500" ${row?.id ? "" : "disabled"} />
      <button class="button button-outline" type="submit" ${row?.id ? "" : "disabled"}>Save description</button>
    </form>`).join("")}`;
  $$(".service-admin-row").forEach(form => form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!form.dataset.serviceId) return;
    const values = formValues(form);
    const { error } = await supabase.from("services").update({ description: String(values.description || "").trim().slice(0, 500) }).eq("id", form.dataset.serviceId);
    if (error) { alert(`Could not save service description: ${showError(error)}`); return; }
    await loadPublicServices();
    await loadAdminTab("services");
  }));
}

$("#dashboardContent").addEventListener("click", async event => {
  const button = event.target.closest("[data-action]");
  if (!button || !currentOwner) return;
  const action = button.dataset.action;
  try {
    if (action === "portfolio-edit") {
      const form = $(`.portfolio-edit-form[data-id="${button.dataset.id}"]`);
      form?.classList.toggle("hidden");
      return;
    }
    if (action === "booking-status") {
      const { error } = await supabase.from("booking_requests").update({ status: button.dataset.status }).eq("id", button.dataset.id);
      if (error) throw error;
      await loadAdminTab("bookings");
    }
    if (action === "delete-row") {
      if (!confirm("Delete this enquiry?")) return;
      const { error } = await supabase.from(button.dataset.table).delete().eq("id", button.dataset.id);
      if (error) throw error;
      await loadAdminTab(currentAdminTab);
    }
    if (action === "testimonial-delete") {
      if (!confirm("Permanently delete this client review?")) return;
      const { error } = await supabase.from("testimonials").delete().eq("id", button.dataset.id);
      if (error) throw error;
      await loadAdminTab("reviews");
      await loadPublicTestimonials();
    }
    if (action === "portfolio-delete") {
      if (!confirm("Delete this portfolio item and its stored file?")) return;
      const marker = "/object/public/portfolio/";
      const url = button.dataset.url || "";
      const offset = url.indexOf(marker);
      if (offset >= 0) {
        const path = decodeURIComponent(url.slice(offset + marker.length));
        const { error: storageError } = await supabase.storage.from("portfolio").remove([path]);
        if (storageError) throw storageError;
      }
      const { error } = await supabase.from("portfolio_items").delete().eq("id", button.dataset.id);
      if (error) throw error;
      await loadAdminTab("portfolio");
      await loadPublicPortfolio();
    }
  } catch (error) { alert(showError(error)); }
});

$("#dashboardContent").addEventListener("change", async event => {
  const input = event.target;
  if (input.dataset.action === "enquiry-status" && currentOwner) {
    const { error } = await supabase.from(input.dataset.table).update({ status: input.value }).eq("id", input.dataset.id);
    if (error) alert(showError(error));
    else await loadAdminTab(currentAdminTab);
  }
  if (input.dataset.action === "testimonial-status" && currentOwner) {
    const { error } = await supabase.from("testimonials").update({ status: input.value }).eq("id", input.dataset.id);
    if (error) alert(showError(error));
    else { await loadAdminTab("reviews"); await loadPublicTestimonials(); }
  }
  if (input.dataset.action === "portfolio-publish" && currentOwner) {
    const { error } = await supabase.from("portfolio_items").update({ is_published: input.checked }).eq("id", input.dataset.id);
    if (error) alert(showError(error));
    else { await loadAdminTab("portfolio"); await loadPublicPortfolio(); }
  }
});

// Initial public content, then restore an existing session if one is present.
loadPublicServices();
loadPublicPortfolio();
loadPublicTestimonials();

async function recordPublicVisit() {
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session?.user) return; // Exclude signed-in owner sessions.
    let visitorId = localStorage.getItem("oluchi_visitor_id");
    if (!visitorId) {
      visitorId = crypto.randomUUID();
      localStorage.setItem("oluchi_visitor_id", visitorId);
    }
    const pagePath = `${location.pathname || "/"}`.slice(0, 500);
    const { error } = await supabase.from("site_visits").insert({ visitor_id: visitorId, page_path: pagePath });
    if (error) console.warn("Visitor analytics could not record this visit.", showError(error));
  } catch (error) {
    console.warn("Visitor analytics unavailable in this browser.", showError(error));
  }
}
supabase.auth.getSession().then(({ data }) => {
  if (data.session?.user) verifyOwner(data.session.user);
  else recordPublicVisit();
}).catch(() => { showOwnerLogin(); recordPublicVisit(); });
