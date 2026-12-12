/* Landing page behaviour. Independent of Supabase so the page always shows. */
(function () {
  const I = {
    users: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 11a3 3 0 1 0 0-6M22 21a6 6 0 0 0-4-5.6",
    loop: "M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3M18 3v4h-4M6 21v-4h4",
    play: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM10 8l6 4-6 4z",
    film: "M3 5h15v14H3zM18 10l4-2.5v9L18 14",
    grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM17.5 14v7M14 17.5h7",
    spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z",
    chat: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
    check: "M5 12l4 4 10-10",
    cal: "M3 5h18v16H3zM3 10h18M8 3v4M16 3v4",
    pulse: "M3 12h4l3-8 4 16 3-8h4",
    mail: "M3 5h18v14H3zM3 6l9 7 9-7",
    zap: "M13 2L4 14h7l-1 8 9-12h-7z",
    globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
    lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
    phone: "M7 2h10v20H7zM11 18h2",
    copy: "M8 8h12v12H8zM4 16V4h12",
    tpl: "M4 4h16v6H4zM4 14h7v6H4zM15 14h5v6h-5z"
  };
  const F = [
    ["users", "Unlimited accounts", "Every YouTube channel and Instagram account you run, each with its own niche, language, audience and upload connection."],
    ["loop", "Unlimited automations", "“Finance Short daily at 6 pm”, “2 Reels on Mon, Wed, Fri”. Pick days, time, time zone and posts per run."],
    ["play", "One-press Run today", "One button starts every active automation on every account at once. They also run by themselves on schedule.", "Core"],
    ["zap", "Quick video: one prompt", "Type one sentence and press one button. It writes the scenes, shows the preview, makes the video and saves it under a label you can pick later.", "New"],
    ["play", "Create a video on demand", "Type an idea, let AI write the scenes or write your own, pick a look and generate a video now. Download it, save it to your library, or turn it into a post.", "New"],
    ["film", "Free 2D video studio", "Animated text videos with music for Shorts, Reels, posts and long videos, recorded in your browser as MP4."],
    ["grid", "Your video library", "Upload a batch of videos once. Each run takes the next unused one for its account.", "New"],
    ["spark", "Three ways to write", "Free built-in AI, your Claude API key, or your own Claude chat. None of them is required."],
    ["chat", "Write all in Claude", "Every waiting post goes into one Claude message: one Send, one paste back.", "New"],
    ["tpl", "Automation templates", "Money tips, myth vs fact, recipes, fitness, study hacks and more. Fill a whole automation in one click.", "New"],
    ["copy", "Copy an automation", "Duplicate any automation as a paused copy and change just what differs, such as the account or the topic.", "New"],
    ["check", "Approval queue", "Turn approval on for any automation, edit the title, caption or video, then approve with one click."],
    ["cal", "Calendar", "See every post and every planned run by week."],
    ["pulse", "Activity log", "Every step the robot took: written, rendered, published, failed."],
    ["mail", "Email alerts", "Get an email when a post publishes, fails, needs approval or needs a video. Switch it per account."],
    ["zap", "Zapier publishing", "Connect each channel once. Works the same with Make, n8n or Pipedream through a webhook."],
    ["globe", "Any language", "Set a language per account, such as English, Hindi or Telugu, and every post is written in it."],
    ["lock", "Private by design", "Each login sees only its own data. Saved keys are write-only and cannot be read back."],
    ["phone", "Phone friendly", "A bottom tab bar on phones, an icon sidebar on tablets, light and dark themes."],
    ["tpl", "Edit before it goes live", "Open any post to change the title, description, tags, hashtags, pinned comment, video or publish time."]
  ];
  const svg = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="${I[n]}"/></svg>`;
  const g = document.getElementById("feat-grid");
  if (g) g.innerHTML = F.map(([i, t, d, tag]) => `<div class="feat"><span class="feat-ico">${svg(i)}</span><h3>${t}${tag ? ` <span class="new-tag">${tag}</span>` : ""}</h3><p>${d}</p></div>`).join("");

  const FMT = { video: "Long video", short: "YouTube Short", reel: "Instagram Reel" };
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const t = document.getElementById("tpl-grid");
  if (t && window.TEMPLATES) t.innerHTML = window.TEMPLATES.map(x => `<div class="tpl-card"><span class="plat ${x.platform} sm"></span><div><b>${x.name}</b><div class="small muted">${FMT[x.format]} · ${x.days.length === 7 ? "every day" : x.days.map(d => DAYS[d]).join(", ")} at ${x.time}</div><p class="small">${x.topic}</p></div></div>`).join("");

  const SAMPLE = {
    post: { format: "short", title: "₹5,000 a month for 10 years #shorts", thumbnail_text: "SIP vs FD", cta: "Follow for a money tip every day",
      scenes: [{ heading: "Most people pick the FD", body: "It feels safe. But inflation quietly eats around 6% a year." },
        { heading: "₹5,000 a month in an SIP", body: "At a 12% average return, 10 years grows to about ₹11.6 lakh." },
        { heading: "The same money in an FD", body: "At 7% you end near ₹8.7 lakh, before tax." },
        { heading: "Start small, start today", body: "Time in the market beats timing the market." }] },
    account: { platform: "youtube", name: "Money Minutes", handle: "@moneyminutes" }
  };
  let previews = [], timer;
  function start() {
    stop();
    if (!window.Studio) return;
    const names = Object.keys(Studio.THEMES);
    const hero = document.getElementById("hero-canvas");
    if (hero) {
      let i = 0;
      const run = () => {
        previews[0] && previews[0].stop();
        previews[0] = Studio.preview(hero, SAMPLE.post, SAMPLE.account, names[i % names.length], 0.3);
        const l = document.getElementById("hero-look"); if (l) l.textContent = "Look: " + Studio.THEMES[names[i % names.length]].name;
        i++;
      };
      run(); timer = setInterval(run, 9000);
    }
    const looks = document.getElementById("looks");
    if (looks) {
      looks.innerHTML = names.map(n => `<figure><canvas data-look="${n}"></canvas><figcaption>${Studio.THEMES[n].name}</figcaption></figure>`).join("");
      looks.querySelectorAll("canvas").forEach(c => previews.push(Studio.preview(c, SAMPLE.post, SAMPLE.account, c.dataset.look, 0.2)));
    }
  }
  function stop() { clearInterval(timer); previews.forEach(p => p && p.stop()); previews = []; }
  window.startLanding = start; window.stopLanding = stop;
  if (document.readyState !== "loading") start(); else document.addEventListener("DOMContentLoaded", start);
  if (document.documentElement.classList.contains("has-session")) stop();
})();
