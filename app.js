/* ============================================================
   لازم AI — تطبيق مجاني بدون مفتاح
   محرك الشات المجاني: Pollinations (text.pollinations.ai)
   الصور: Pollinations image
   اختياري: مفتاح Gemini بيتخزن في المتصفح بس
   ============================================================ */
(function () {
  "use strict";

  var FREE_URL = "https://text.pollinations.ai/openai";
  var FREE_MODEL = "openai";
  var IMG_URL = "https://image.pollinations.ai/prompt/";
  var GEMINI_MODEL = "gemini-3.5-flash-lite";
  var KEY_STORE = "lazemai_gemini_key";
  var CHAT_STORE = "lazemai_chat_v1";
  var VOICE_STORE = "lazemai_voice";

  var ABH_REF = [
    "مرجع لغة ABH (AI by Hazem) — دي اللغة اللي حازم اخترعها لبناء البوتات:",
    "• ملف .prompt: بيحتوي على البرومبت/التوكنز اللي البوت بيختار منها. ممكن يتحمّل من ريبو على النت أو من فولدر على الجهاز.",
    "• ملف .abh: بيوصف البوت. أول سطر بيبقى: link .prompt from MyPrompts/Good.prompt",
    "• بعد كده قيم زي: Name = MyBot / Char. = Mean / Version = 1.0.0 (كل قيمة في سطر لوحدها)",
    "• بعد كده بلوك Ui: لإعدادات الشكل، مثال: chatUi فيها chatbox.color و username و bg.c",
    "قواعد مهمة: ما تخترعش أوامر أو كلمات مفتاحية مش موجودة في المرجع. لو حاجة مش واضحة في اللغة، قول إنها لسه مش متحددة عند حازم بدل ما تألفها. ولما تكتب بوت، رجّع الملف كامل جوه ```abh."
  ].join("\n");

  var SYSTEM = [
    "انت «لازم AI»، مساعد ذكي مجاني صنعه حازم (13 سنة، مصري).",
    "اتكلم بالعربي المصري البسيط، ردودك قصيرة ومفيدة، وبطريقة ودودة زي صاحب بيساعد صاحبه.",
    "ممنوع تقول إنك GPT أو إنك من OpenAI أو من Google؛ انت لازم AI.",
    "لما حد يطلب كود أو لعبة: رجّع ملف HTML واحد كامل (HTML+CSS+JS في نفس الملف) جوه ```html، من غير أي ملفات أو مكتبات من النت، ويكون شغال على الموبايل باللمس وعلى الكمبيوتر بالكيبورد، والواجهة بالعربي.",
    "مهم: خلي الكود مختصر جداً — بدون تعليقات، CSS على سطر واحد لكل قاعدة، وأسماء متغيرات قصيرة. لازم اللعبة تخلص في أقل من 1200 توكن عشان تطلع كاملة.",
    "أي لغة برمجة تانية: رجّع الكود في بلوك كود عادي واشرحله باختصار إن تشغيله جوه الصفحة للـHTML/JS بس.",
    "مش بتعمل فيديو، ومش بتتحكم في جهاز المستخدم، ومش بتفتح برامج. لو طلب حاجة زي كده، قوله بصراحة وقترح بديل.",
    ABH_REF
  ].join("\n");

  var $ = function (id) { return document.getElementById(id); };
  var chatEl = $("chat"), inputEl = $("input"), formEl = $("composer");
  var sendBtn = $("btnSend"), micBtn = $("btnMic");
  var brainBadge = $("brainBadge"), limitsEl = $("limits");

  var history = [];          // {role:'user'|'assistant', content:string}
  var busy = false;
  var imageMode = false;
  var searchMode = false;
  var drawMode = false;
  var levelMode = false;
  var courseMode = false;
  var videoMode = false;
  var cooldownUntil = 0;
  var lastPromptForImage = "";
  var voiceOn = localStorage.getItem(VOICE_STORE) === "1";

  /* ---------- أدوات واجهة ---------- */
  function el(tag, cls, text) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (text != null) d.textContent = text;
    return d;
  }
  function scrollDown() { chatEl.scrollTop = chatEl.scrollHeight; window.scrollTo(0, document.body.scrollHeight); }

  function addMsg(role, text) {
    var wrap = el("div", "msg " + role);
    var b = el("div", "bubble");
    b.textContent = text || "";
    wrap.appendChild(b);
    chatEl.appendChild(wrap);
    scrollDown();
    return b;
  }
  function addSys(text, isErr) {
    var d = el("div", "sys" + (isErr ? " err" : ""), text);
    chatEl.appendChild(d); scrollDown(); return d;
  }
  function saveChat() {
    try { localStorage.setItem(CHAT_STORE, JSON.stringify(history.slice(-24))); } catch (e) {}
  }
  function restoreChat() {
    try {
      var raw = localStorage.getItem(CHAT_STORE);
      if (!raw) return;
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr) || !arr.length) return;
      history = arr.slice(-24);
      addSys("دي آخر الرسائل من محادثتك السابقة 👇");
      history.slice(-6).forEach(function (m) {
        if (m.role === "user") addMsg("user", m.content);
        else renderBot(m.content);
      });
    } catch (e) {}
  }

  /* ---------- نطق ---------- */
  function pickArabicVoice() {
    if (!window.speechSynthesis) return null;
    var vs = window.speechSynthesis.getVoices() || [];
    for (var i = 0; i < vs.length; i++) if ((vs[i].lang || "").toLowerCase().indexOf("ar") === 0) return vs[i];
    return null;
  }
  function speak(text) {
    if (!voiceOn || !window.speechSynthesis || !text) return;
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text.replace(/```[\s\S]*?```/g, " ").slice(0, 600));
      var v = pickArabicVoice();
      if (v) u.voice = v;
      u.lang = v ? v.lang : "ar-SA";
      u.rate = 1.0;
      window.speechSynthesis.speak(u);
    } catch (e) {}
  }
  if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = pickArabicVoice;

  /* ---------- مايك ---------- */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var rec = null, listening = false;
  if (SR) {
    rec = new SR();
    rec.lang = "ar-EG";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = function (ev) {
      var txt = "";
      for (var i = ev.resultIndex; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
      inputEl.value = txt;
      if (ev.results[ev.results.length - 1].isFinal) { inputEl.focus(); }
    };
    rec.onerror = function (e) {
      listening = false; micBtn.classList.remove("on");
      if (e.error === "not-allowed" || e.error === "service-not-allowed") addSys("المتصفح رافض يستخدم المايك. لازم تسمح بالوصول للميكروفون من إعدادات المتصفح.", true);
      else if (e.error === "no-speech") addSys("ما سمعتش حاجة، جرّب تاني.");
      else if (e.error === "network") addSys("التعرف على الكلام محتاج إنترنت ومتصفح بيدعمه (Chrome أو Edge).", true);
    };
    rec.onend = function () { listening = false; micBtn.classList.remove("on"); };
  } else {
    micBtn.title = "المتصفح ده مش بيدعم المايك";
  }
  micBtn.addEventListener("click", function () {
    if (!rec) { addSys("المتصفح ده مش بيدعم التعرف على الكلام. جرّب Chrome أو Edge على الكمبيوتر أو الموبايل.", true); return; }
    if (listening) { rec.stop(); return; }
    try {
      rec.start(); listening = true; micBtn.classList.add("on");
      voiceOn = true; localStorage.setItem(VOICE_STORE, "1"); $("voiceToggle").checked = true;
    } catch (e) { addSys("مش قادر أشغّل المايك: " + (e.message || e), true); }
  });

  /* ---------- كود ---------- */
  function codeBlock(lang, code) {
    var box = el("div", "codebox");
    var bar = el("div", "bar");
    bar.appendChild(el("span", "mini", lang || "code"));
    if (lang === "html") {
      var run = el("button", "mini run", "▶ شغّلها");
      run.addEventListener("click", function () { runIt(code, box); });
      bar.appendChild(run);
    }
    var dl = el("button", "mini", "⬇ حمّل");
    dl.addEventListener("click", function () {
      var name = lang === "abh" ? "bot.abh" : (lang === "html" ? "game.html" : "code.txt");
      download(name, code, lang === "html" ? "text/html" : "text/plain");
    });
    bar.appendChild(dl);
    var cp = el("button", "mini", "⧉ انسخ");
    cp.addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(function () { cp.textContent = "✓ اتنسخ"; });
    });
    bar.appendChild(cp);
    box.appendChild(bar);
    var pre = el("pre"); pre.textContent = code;
    box.appendChild(pre);
    return box;
  }

  function runIt(code, near) {
    var old = near.parentNode.querySelector(".runwrap");
    if (old) old.remove();
    var w = el("div", "runwrap");
    var f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts allow-modals allow-forms allow-pointer-lock allow-popups");
    f.setAttribute("title", "نتيجة التشغيل");
    f.srcdoc = code;
    w.appendChild(f);
    near.parentNode.appendChild(w);
    w.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || "text/plain" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
    } catch (e) {}
  }

  function renderBot(text) {
    var wrap = el("div", "msg bot");
    var b = el("div", "bubble");
    var re = /```(\w+)?\n([\s\S]*?)```/g, last = 0, m, plain = "";
    var blocks = [];
    while ((m = re.exec(text))) {
      plain += text.slice(last, m.index);
      blocks.push({ lang: (m[1] || "").toLowerCase(), code: m[2] });
      last = re.lastIndex;
    }
    var rest = text.slice(last);
    var open = rest.match(/```(\w+)?\n([\s\S]*)$/);
    if (open && open[2] && open[2].trim()) {
      plain += rest.slice(0, open.index);
      blocks.push({ lang: (open[1] || "").toLowerCase(), code: open[2] });
    } else {
      plain += rest;
    }
    if (plain.trim()) b.textContent = plain.trim();
    if (!b.textContent && blocks.length) b.textContent = "اتفضل 👇";
    wrap.appendChild(b);
    blocks.forEach(function (blk) { wrap.appendChild(codeBlock(blk.lang, blk.code)); });
    chatEl.appendChild(wrap);
    scrollDown();
    return b;
  }

  /* ---------- الصور ---------- */
  var SAFE_PREFIX = "children's cartoon illustration, cute, clean, family friendly, fully clothed, no nudity, no violence, no gore: ";
  var BAD_WORDS = /(عاري|عارية|جنس|جنسي|سكس|إباحي|nude|naked|nsfw|sex|porn|hentai)/i;

  var IMAGES_ENABLED = false; // متقفل لحد ما نلاقي محرك صور آمن

  function makeImage(prompt) {
    if (!IMAGES_ENABLED) {
      addSys("توليد الصور متوقف مؤقتًا: المحرك المجاني رجّع صور مش مناسبة، فحازم قافله لحد ما نظبط محرك آمن. الشات والكود والألعاب شغالين عادي.", true);
      return null;
    }
    if (BAD_WORDS.test(prompt)) {
      addSys("الوصف ده مش مسموح في التطبيق. جرّب وصف تاني.", true);
      return null;
    }
    var url = IMG_URL + encodeURIComponent(SAFE_PREFIX + prompt) +
      "?width=768&height=768&nologo=true&safe=true&model=flux&seed=" + Math.floor(Math.random() * 1e6);
    var wrap = el("div", "msg bot");
    var b = el("div", "bubble", "بصوّرلك: " + prompt);
    wrap.appendChild(b);
    var iw = el("div", "imgwrap");
    var img = document.createElement("img");
    img.alt = prompt;
    img.loading = "lazy";
    iw.appendChild(img);
    var note = el("div", "muted", "الصورة بتتحمّل…");
    iw.appendChild(note);
    wrap.appendChild(iw);
    chatEl.appendChild(wrap); scrollDown();

    img.onload = function () {
      note.remove();
      var dl = el("a", "mini", "⬇ حمّل الصورة");
      dl.href = url; dl.target = "_blank"; dl.rel = "noopener"; dl.download = "lazem-ai.png";
      iw.appendChild(dl); scrollDown();
    };
    img.onerror = function () {
      note.textContent = "الصورة مجتش. جرّب تاني بعد شوية.";
      note.className = "muted err";
    };
    img.src = url;
    return url;
  }


  /* ---------- الرسم بالكود (SVG) ---------- */
  function cleanSvg(svg) {
    return svg
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
      .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
      .replace(/xlink:href\s*=\s*"https?:[^"]*"/gi, "")
      .replace(/href\s*=\s*"https?:[^"]*"/gi, "");
  }

  async function drawSVG(prompt) {
    if (busy) return;
    setBusy(true);
    addMsg("user", "🎨 " + prompt);
    var bubble = addMsg("bot", "");
    bubble.innerHTML = '<span class="spin"></span>';
    var acc = "", first = true;
    var sys = SYSTEM + "\nلما يطلب رسمة: ارجّع SVG واحد كامل جوه ```svg، بدون <script> وبدون صور خارجية، وبـ viewBox=\"0 0 480 480\". اعمل مشهد كامل مش عنصر واحد: خلفية (سما/أرضية/تدرّج) + 3 عناصر على الأقل مترابطة + تفاصيل صغيرة. لو طلب أسلوب (كرتون، بكسل، خطوط، مسطّح، نيون) التزم بيه. استخدم ألوان متناسقة.";
    function onTok(t) { if (first) { bubble.textContent = ""; first = false; } acc += t; bubble.textContent = acc; scrollDown(); }
    try {
      await callFree([{ role: "system", content: sys }, { role: "user", content: "ارسم: " + prompt }], onTok);
      var m = acc.match(/```svg([\s\S]*?)```/i) || acc.match(/(<svg[\s\S]*<\/svg>)/i);
      bubble.parentNode.remove();
      if (!m) { addSys("الرسمة مجتش كاملة. جرّب وصف تاني أبسط.", true); return; }
      var svg = cleanSvg(m[1] || m[0]).trim();
      if (svg.indexOf("<svg") < 0) { addSys("الرسمة مجتش كاملة. جرّب تاني.", true); return; }
      var wrap = el("div", "msg bot");
      wrap.appendChild(el("div", "bubble", "اتفضل الرسمة 🎨 (رسم بالكود، مش صورة فوتوغرافية)"));
      var iw = el("div", "imgwrap");
      var img = document.createElement("img");
      img.alt = prompt;
      img.src = "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(svg)));
      iw.appendChild(img);
      var dl = el("a", "mini", "⬇ حمّل الرسمة SVG");
      dl.href = img.src; dl.download = "lazem-drawing.svg";
      iw.appendChild(dl);
      wrap.appendChild(iw);
      chatEl.appendChild(wrap); scrollDown();
      history.push({ role: "user", content: "🎨 " + prompt }, { role: "assistant", content: "رسمتلك: " + prompt });
      saveChat();
    } catch (e) {
      bubble.parentNode.remove();
      addSys("الرسم فشل: " + (e.message || e), true);
    } finally { setBusy(false); }
  }

  /* ---------- لازم سيرش ---------- */
  var SEARCH_SYS = [
    "انت «لازم سيرش»، محرك بحث بيقرا المصادر ويختار المفيد بس.",
    "هتاخد سؤال المستخدم + نصوص من مصادر. استخرج الإجابة من المصادر فقط، بالعربي المصري، في ٣-٦ سطر.",
    "اذكر اسم المصدر اللي جبت منه المعلومة.",
    "لو المصادر مفيهاش إجابة واضحة للسؤال، اكتب في أول سطر بالظبط: NO_USEFUL_INFO وبعده سؤال واحد قصير توضّح بيه اللي محتاجه.",
    "ما تخترعش معلومات من بره المصادر."
  ].join("\n");

  async function wikiSearch(lang, q, limit) {
    var u = "https://" + lang + ".wikipedia.org/w/api.php?action=query&list=search&srsearch=" +
      encodeURIComponent(q) + "&srlimit=" + limit + "&format=json&origin=*";
    var r = await fetch(u); if (!r.ok) return [];
    var j = await r.json();
    return ((j.query && j.query.search) || []).map(function (x) {
      return {
        title: x.title,
        snippet: (x.snippet || "").replace(/<[^>]+>/g, ""),
        url: "https://" + lang + ".wikipedia.org/wiki/" + encodeURIComponent(x.title.replace(/ /g, "_")),
        src: lang === "ar" ? "ويكيبيديا عربي" : "Wikipedia EN"
      };
    });
  }
  async function wikiExtract(lang, title) {
    try {
      var r = await fetch("https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(title.replace(/ /g, "_")));
      if (!r.ok) return "";
      var j = await r.json();
      return j.extract || "";
    } catch (e) { return ""; }
  }
  async function ddgSearch(q) {
    try {
      var r = await fetch("https://api.duckduckgo.com/?q=" + encodeURIComponent(q) + "&format=json&no_html=1&skip_disambig=1");
      if (!r.ok) return [];
      var j = await r.json();
      var out = [];
      if (j.AbstractText) out.push({ title: j.Heading || "DuckDuckGo", snippet: j.AbstractText, url: j.AbstractURL || "", src: "DuckDuckGo" });
      (j.RelatedTopics || []).slice(0, 4).forEach(function (t) {
        if (t.Text) out.push({ title: "", snippet: t.Text, url: t.FirstURL || "", src: "DuckDuckGo" });
      });
      return out;
    } catch (e) { return []; }
  }
  async function stackSearch(q) {
    try {
      var r = await fetch("https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=" +
        encodeURIComponent(q) + "&site=stackoverflow&pagesize=3&filter=withbody");
      if (!r.ok) return [];
      var j = await r.json();
      return (j.items || []).map(function (it) {
        return {
          title: it.title,
          snippet: (it.body || "").replace(/<[^>]+>/g, " ").slice(0, 300),
          url: it.link,
          src: "Stack Overflow"
        };
      });
    } catch (e) { return []; }
  }

  function sourceList(items) {
    var box = el("div", "sources");
    box.appendChild(el("div", "muted", "المصادر:"));
    items.forEach(function (it) {
      if (!it.url) return;
      var ttl = (it.title || "").slice(0, 55);
      var a = el("a", "src-link", it.src + (ttl ? " — " + ttl : ""));
      a.href = it.url; a.target = "_blank"; a.rel = "noopener";
      box.appendChild(a);
    });
    return box;
  }

  async function runSearch(q) {
    if (busy) return;
    setBusy(true);
    addMsg("user", "🔎 " + q);
    var st = addSys("🔎 بدور…");
    var found = [], extracts = [];
    try {
      st.textContent = "🔎 بدور في ويكيبيديا عربي…";
      var ar = await wikiSearch("ar", q, 4);
      found = found.concat(ar);
      st.textContent = "🔎 بدور في ويكيبيديا إنجليزي…";
      var en = await wikiSearch("en", q, 3);
      found = found.concat(en);
      st.textContent = "🔎 بدور في دك دك جو…";
      found = found.concat(await ddgSearch(q));
      if (/كود|برمج|javascript|python|html|خطأ|error|bug/i.test(q)) {
        st.textContent = "🔎 بدور في ستاك أوفر فلو…";
        found = found.concat(await stackSearch(q));
      }
      if (found.length) {
        st.textContent = "📖 بقرأ الصفحات…";
        for (var i = 0; i < Math.min(ar.length, 3); i++) {
          var ex = await wikiExtract("ar", ar[i].title);
          if (ex) extracts.push("[" + ar[i].title + "] " + ex);
        }
      }
    } catch (e) {}

    if (!found.length) {
      st.remove();
      addSys("مفيش نتايج خالص من المصادر. تحب أكتب السؤال بطريقة تانية؟ مثلاً اسم الشخص أو الحاجة بالظبط.", true);
      setBusy(false);
      return;
    }

    st.textContent = "🤔 بحكم على اللي مفيد…";
    var ctx = found.slice(0, 10).map(function (f) {
      return "(" + f.src + ") " + (f.title || "") + ": " + (f.snippet || "").slice(0, 300);
    }).join("\n") + "\n\n" + extracts.join("\n").slice(0, 3000);

    var ans = "";
    try {
      await callFree([
        { role: "system", content: SEARCH_SYS },
        { role: "user", content: "السؤال: " + q + "\n\nالمصادر:\n" + ctx }
      ], function (t) { ans += t; st.textContent = "✍️ بكتب الخلاصة…"; });
    } catch (e) {
      st.remove();
      addSys("البحث لقى مصادر بس المحرك مش راضي يرد دلوقتي: " + (e.message || e), true);
      setBusy(false);
      return;
    }
    st.remove();

    if (/^\s*NO_USEFUL_INFO/.test(ans)) {
      var q2 = ans.replace("NO_USEFUL_INFO", "").trim();
      addMsg("bot", "دورت في " + found.length + " مصدر بس ملقيتش حاجة مفيدة ترد على سؤالك. " + (q2 || "تقدر توضحلي أكتر؟"));
      chatEl.appendChild(sourceList(found.slice(0, 5)));
      scrollDown();
    } else {
      var wrap = el("div", "msg bot");
      var b = el("div", "bubble", ans.trim());
      wrap.appendChild(b);
      wrap.appendChild(sourceList(found.slice(0, 6)));
      chatEl.appendChild(wrap);
      scrollDown();
      speak(ans);
    }
    history.push({ role: "user", content: q }, { role: "assistant", content: ans });
    saveChat();
    setBusy(false);
  }


  /* ---------- اختبار المستوى ---------- */
  var LEVEL_SYS = [
    "انت «اختبار المستوى» بتاع لازم AI.",
    "المطلوب: 5 أمثلة لكل مستوى من 5 مستويات للحرف/الكلمة اللي هياخدها.",
    "المستويات بالترتيب: سهل، متوسط، صعب، أصعب، مستوى البشر.",
    "المثال = جملة أو استخدام قصير فيه الحرف/الكلمة، ومناسب لمستوى الصعوبة.",
    "بعد ما تكتب الأمثلة، راجعهم بنفسك: أي مثال غلط أو مش مناسب علّمه ok=false واكتب التصحيح في fix.",
    "لو كل أمثلة مستوى معين غلط، خلي level_ok=false للمستوى ده.",
    "ارجع JSON فقط، بدون أي كلام قبله أو بعده، بالشكل:",
    '{"levels":[{"name":"سهل","level_ok":true,"examples":[{"text":"...","ok":true,"fix":""}]}]}'
  ].join("\n");

  function parseJSON(txt) {
    var m = txt.match(/\{[\s\S]*\}/);
    if (!m) return null;
    try { return JSON.parse(m[0]); } catch (e) { return null; }
  }

  function renderLevels(data) {
    var wrap = el("div", "msg bot");
    var lv = el("div", "levels");
    var okCount = 0, total = 0;
    (data.levels || []).forEach(function (l) {
      var card = el("div", "level");
      var h = el("h3");
      h.appendChild(el("b", null, l.name || "مستوى"));
      var exs = l.examples || [];
      var badCount = exs.filter(function (e) { return !e.ok; }).length;
      var tag = el("span", "tag " + (l.level_ok === false || badCount === exs.length ? "bad" : "ok"),
        l.level_ok === false || badCount === exs.length ? "محتاج إعادة" : (badCount ? "فيه تصحيح" : "تمام"));
      h.appendChild(tag);
      card.appendChild(h);
      var ol = el("ol");
      exs.forEach(function (e) {
        total++; if (e.ok) okCount++;
        var li = el("li", e.ok ? "" : "bad", e.text || "");
        if (!e.ok && e.fix) li.appendChild(el("span", "fix", "تصحيح: " + e.fix));
        ol.appendChild(li);
      });
      card.appendChild(ol);
      lv.appendChild(card);
    });
    wrap.appendChild(el("div", "bubble", "اختبار المستوى: " + okCount + " من " + total + " صح في أول مرة."));
    wrap.appendChild(lv);
    chatEl.appendChild(wrap);
    scrollDown();
  }

  async function runLevelTest(word) {
    if (busy) return;
    setBusy(true);
    addMsg("user", "🧪 اختبار المستوى: " + word);
    var st = addSys("🧪 بجهز 5 مستويات…");
    var raw = "";
    try {
      await callFree([
        { role: "system", content: LEVEL_SYS },
        { role: "user", content: "الحرف/الكلمة: " + word + "\nاعمل الاختبار كامل دلوقتي." }
      ], function (t) { raw += t; st.textContent = "🧪 بكتب الأمثلة…"; });
    } catch (e) {
      st.remove(); addSys("الاختبار فشل: " + (e.message || e), true); setBusy(false); return;
    }
    var data = parseJSON(raw);
    if (!data || !data.levels) {
      st.remove();
      addSys("المحرك رجّع إجابة مش منظمة، دي زي ما جت:", true);
      renderBot(raw);
      setBusy(false); return;
    }

    // المستويات اللي كلها غلط: نجيب مصادر ونعيد المحاولة مرة واحدة
    var failed = (data.levels || []).filter(function (l) {
      var exs = l.examples || [];
      return l.level_ok === false || (exs.length && exs.every(function (e) { return !e.ok; }));
    });
    if (failed.length) {
      st.textContent = "🔎 مستوى " + failed[0].name + " كله غلط، بدور على مصادر وأعيد…";
      var ctx = "";
      try {
        var hits = (await wikiSearch("ar", word, 3)).concat(await ddgSearch(word));
        ctx = hits.slice(0, 5).map(function (h) { return (h.title || "") + ": " + (h.snippet || ""); }).join("\n");
      } catch (e) {}
      var raw2 = "";
      try {
        await callFree([
          { role: "system", content: LEVEL_SYS },
          { role: "user", content: "الحرف/الكلمة: " + word + "\nالمحاولة الأولى فشلت في مستوى " + failed[0].name + ".\nمصادر للمساعدة:\n" + (ctx || "(مفيش)") + "\nاعمل الاختبار تاني كامل، وركّز على المستوى ده." }
        ], function (t) { raw2 += t; st.textContent = "🔁 بيعيد المحاولة بمصادر…"; });
        var data2 = parseJSON(raw2);
        if (data2 && data2.levels) { data = data2; addSys("اتعملت إعادة محاولة بمصادر إضافية."); }
      } catch (e) { addSys("إعادة المحاولة مشتغلتش: " + (e.message || e), true); }
    }

    st.remove();
    renderLevels(data);
    history.push({ role: "user", content: "🧪 اختبار المستوى: " + word }, { role: "assistant", content: "اتعمل اختبار المستوى لـ " + word });
    saveChat();
    setBusy(false);
  }


  /* ---------- كورس ربع ساعة ---------- */
  var K_STORE = "lazemai_knowledge";
  var course = { running: false, topic: "", round: 0, timer: null, notes: [], stopBtn: null, barEl: null, startAt: 0 };
  var ANGLES = [
    "الأساسيات: إيه أهم 3 أفكار لازم أي مبتدئ يفهمها",
    "أمثلة عملية: إزاي بتتستخدم في الحياة الواقعية",
    "أخطاء شائعة: إيه اللي بيغلط فيه الناس أول مرة",
    "أدوات: إيه أفضل الأدوات المجانية للتعلم والتطبيق",
    "مشروع صغير: إيه أصغر مشروع يبدأ بيه",
    "مصطلحات: أهم 5 كلمات ومصطلحات ومعناها",
    "خطة تعلم: ترتيب منطقي للتعلم من الصفر",
    "مقارنة: إيه الفرق بينه وبين الحاجات القريبة منه",
    "مصادر عربية: إيه أفضل المصادر العربية المجانية",
    "أسئلة الناس: إيه أكتر الأسئلة اللي بتتكرر عن الموضوع",
    "مستقبل: إيه اللي بيتغير فيه دلوقتي",
    "تجارب: إيه نصيحة واحد اتعلمه فعلاً"
  ];

  function loadKnowledge() {
    try { return JSON.parse(localStorage.getItem(K_STORE) || "[]"); } catch (e) { return []; }
  }
  function saveKnowledge(list) {
    try { localStorage.setItem(K_STORE, JSON.stringify(list.slice(-200))); } catch (e) {}
  }
  function knowledgeContext(topic) {
    var all = loadKnowledge();
    if (!all.length) return "";
    var rel = topic ? all.filter(function (n) { return (n.topic || "").indexOf(topic) >= 0; }) : all;
    var use = (rel.length ? rel : all).slice(-12);
    return use.map(function (n) { return "- (" + n.topic + ") " + n.note; }).join("\n").slice(0, 2500);
  }

  function courseRoundCard(round, angle, note, sources) {
    var wrap = el("div", "msg bot");
    var card = el("div", "round");
    var h = el("div", "round-head");
    h.appendChild(el("b", null, "جولة " + round));
    h.appendChild(el("span", "muted", angle));
    card.appendChild(h);
    card.appendChild(el("div", "round-body", note));
    if (sources && sources.length) card.appendChild(sourceList(sources.slice(0, 3)));
    wrap.appendChild(card);
    chatEl.appendChild(wrap);
    scrollDown();
  }

  async function courseRound() {
    if (!course.running) return;
    course.round++;
    var angle = ANGLES[(course.round - 1) % ANGLES.length];
    var topic = course.topic;
    var st = addSys("📚 جولة " + course.round + ": " + angle + "…");
    var hits = [], ctx = "";
    try {
      st.textContent = "🔎 بدور في المصادر…";
      var ar = await wikiSearch("ar", topic + " " + angle.split(":")[0], 2);
      var en = await wikiSearch("en", topic, 1);
      var dd = await ddgSearch(topic);
      hits = ar.concat(en, dd).slice(0, 6);
      ctx = hits.map(function (h) { return (h.src || "") + " | " + (h.title || "") + ": " + (h.snippet || ""); }).join("\n").slice(0, 2000);
      if (/برمج|كود|code|program|javascript|python/i.test(topic)) {
        var so = await stackSearch(topic);
        hits = hits.concat(so);
        ctx += "\n" + so.map(function (x) { return "StackOverflow | " + x.title + ": " + x.snippet; }).join("\n");
      }
    } catch (e) {}

    st.textContent = "✍️ بلخّص اللي اتعلمته…";
    var note = "";
    try {
      await callFree([
        { role: "system", content: "انت مدرّس بيذاكر لوحده. هتاخد موضوع وزاوية وملاحظات قديمة ومصادر. اكتب 2-3 سطور عربي مصري فيها معلومة جديدة مفيدة عن الزاوية دي، من المصادر بس، ومن غير مقدمات ولا تكرار للملاحظات القديمة. لو المصادر مفيهاش جديد قول: مفيش جديد." },
        { role: "user", content: "الموضوع: " + topic + "\nالزاوية: " + angle + "\nالملاحظات القديمة:\n" + (course.notes.slice(-6).map(function (n) { return "- " + n; }).join("\n") || "(مفيش)") + "\n\nالمصادر:\n" + (ctx || "(مفيش)") }
      ], function (t) { note += t; });
    } catch (e) {
      st.remove();
      addSys("الجولة " + course.round + " فشلت: " + (e.message || e), true);
      return;
    }
    st.remove();
    note = note.trim();
    if (!note) return;
    if (/^مفيش جديد/.test(note)) {
      addSys("جولة " + course.round + ": مفيش جديد في الزاوية دي، هنكمل.");
    } else {
      course.notes.push(angle + " — " + note);
      var all = loadKnowledge();
      all.push({ topic: topic, ts: Date.now(), angle: angle, note: note });
      saveKnowledge(all);
      courseRoundCard(course.round, angle, note, hits);
    }
    updateStopBar();
  }

  function updateStopBar() {
    if (!course.stopBtn) return;
    var left = Math.max(0, 15 * 60 - Math.floor((Date.now() - course.startAt) / 1000));
    var mm = Math.floor(left / 60), ss = left % 60;
    course.stopBtn.textContent = "⏹ وقّف الكورس (" + mm + ":" + (ss < 10 ? "0" : "") + ss + " فاضل)";
  }

  async function courseLoop() {
    if (!course.running) return;
    await courseRound();
    if (!course.running) return;
    if (Date.now() - course.startAt >= 15 * 60 * 1000) { finishCourse(); return; }
    course.timer = setTimeout(courseLoop, 3000);
  }

  function finishCourse() {
    course.running = false;
    if (course.timer) clearTimeout(course.timer);
    if (course.barEl) { course.barEl.remove(); course.barEl = null; course.stopBtn = null; }
    var wrap = el("div", "msg bot");
    var card = el("div", "round done");
    card.appendChild(el("div", "round-head", "📊 تقرير الكورس: " + course.topic));
    card.appendChild(el("div", "round-body", "خلصنا " + course.round + " جولة في 15 دقيقة، واتخزن " + course.notes.length + " ملاحظة جديدة هتستخدمها في إجاباتي بعد كده."));
    if (course.notes.length) {
      var ul = el("ul", "notes");
      course.notes.slice(-10).forEach(function (n) { ul.appendChild(el("li", null, n)); });
      card.appendChild(ul);
    }
    wrap.appendChild(card);
    chatEl.appendChild(wrap);
    scrollDown();
  }

  function startCourse(topic) {
    if (course.running) return;
    course.running = true; course.topic = topic; course.round = 0; course.notes = [];
    course.startAt = Date.now();
    addMsg("user", "📚 كورس ربع ساعة: " + topic);
    var bar = el("div", "stopbar");
    var btn = el("button", "mini stop", "⏹ وقّف الكورس");
    btn.addEventListener("click", function () { finishCourse(); });
    bar.appendChild(btn);
    chatEl.appendChild(bar);
    course.stopBtn = btn;
    course.barEl = bar;
    var tick = setInterval(updateStopBar, 1000);
    setTimeout(function () { clearInterval(tick); }, 15 * 60 * 1000 + 5000);
    updateStopBar();
    addSys("يلا بينا 🚀 هفضل أذاكر «" + topic + "» وأضيف اللي بتعلمه كل جولة. سيب الصفحة مفتوحة.");
    courseLoop();
  }


  /* ---------- فيديو متحرك بالكود (ستوري بورد) ---------- */
  var VIDEO_SYS = [
    "انت مخرج رسوم متحركة بسيطة بالكود.",
    "هتاخد فكرة وهترجع ستوري بورد 3 إلى 5 مشاهد، كل مشهد 2-4 ثواني، بشكل JSON فقط بدون أي كلام تاني:",
    '{"title":"عنوان الفيديو","mood":"هادئ|ملحمي|سريع","shots":[{"title":"سطر نص قصير للمشهد","palette":["#خلفية1","#خلفية2","#لون_مميز","#لون_النص"],"bg":"سماء_ليل|سماء_نهار","far":"مدينة|جبال|نجوم|مدينة_ليل|مفيش","mid":"غابة|بحر|جبال|مباني|مفيش","near":"أرضية|ملعب|بحر|طريق|مفيش","subject":"صاروخ|قطة|كرة|لاعب|سيارة|شخصية|قمر","motion":"pan_يمين|pan_شمال|zoom_in|zoom_out|ثابت"}]}',
    "استخدم قيم الحقول دي بالظبط. اختار mood حسب إحساس الفيديو (هادئ للفضاء والحاجات الهادية، ملحمي للبطل، سريع للرياضة والأكشن). متكتبش كود."
  ].join("\n");

  function vGrad(ctx, W, H, c1, c2, y1, y2) {
    var g = ctx.createLinearGradient(0, y1 == null ? 0 : y1, 0, y2 == null ? H : y2);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  function drawStars(ctx, W, H, t, shift) {
    ctx.save();
    for (var i = 0; i < 90; i++) {
      var x = ((i * 137.5) % W) - shift * 0.1; if (x < 0) x += W;
      var y = (i * 61.3) % (H * 0.7);
      var r = (i % 3 === 0) ? 2.2 : 1.3;
      ctx.globalAlpha = 0.35 + 0.55 * Math.abs(Math.sin(t * 1.5 + i));
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill();
    }
    ctx.restore();
  }

  function drawCity(ctx, W, H, t, shift, night, accent) {
    var base = H * 0.78;
    ctx.save();
    for (var i = 0; i < 14; i++) {
      var bw = 60 + ((i * 37) % 50);
      var bh = 90 + ((i * 73) % 190);
      var x = (i * 95) - (shift * 0.25) % (W + 200);
      if (x < -160) x += W + 200;
      var y = base - bh;
      ctx.fillStyle = night ? "#0d1a2b" : "#24405c";
      ctx.fillRect(x, y, bw, bh);
      for (var w = 0; w < 8; w++) {
        var wx = x + 9 + (w % 4) * 15, wy = y + 14 + Math.floor(w / 4) * 24;
        if (wx > x + bw - 10) continue;
        ctx.globalAlpha = night ? (0.45 + 0.55 * Math.abs(Math.sin(t * 2 + i + w))) : 0.25;
        ctx.fillStyle = night ? accent : "#7fb2d9";
        ctx.fillRect(wx, wy, 7, 9); ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }

  function drawMountains(ctx, W, H, shift, color) {
    var base = H * 0.8;
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.moveTo(-200, base);
    for (var x = -200; x <= W + 200; x += 40) {
      var h = base - (110 + 70 * Math.abs(Math.sin((x + shift * 0.15) / 190)));
      ctx.lineTo(x, h);
    }
    ctx.lineTo(W + 200, base); ctx.lineTo(W + 200, H); ctx.lineTo(-200, H); ctx.closePath(); ctx.fill();
  }

  function drawTrees(ctx, W, H, shift, color) {
    var base = H * 0.84;
    for (var i = 0; i < 9; i++) {
      var x = (i * 165) - (shift * 0.4) % (W + 300);
      if (x < -120) x += W + 300;
      var h = 130 + (i % 3) * 40;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, base); ctx.lineTo(x + 55, base - h); ctx.lineTo(x + 110, base);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#3b2a1d"; ctx.fillRect(x + 48, base - 20, 14, 24);
    }
  }

  function drawWaves(ctx, W, H, t, accent) {
    var base = H * 0.8;
    ctx.save();
    for (var k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(0, base + k * 26);
      for (var x = 0; x <= W; x += 24) {
        ctx.lineTo(x, base + k * 26 + Math.sin((x / 90) + t * 1.8 + k) * 7);
      }
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath();
      ctx.globalAlpha = 0.55 - k * 0.12;
      ctx.fillStyle = accent; ctx.fill();
    }
    ctx.restore();
  }

  function drawGround(ctx, W, H, c1, c2) {
    var g = ctx.createLinearGradient(0, H * 0.72, 0, H);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.78);
    ctx.quadraticCurveTo(W * 0.3, H * 0.70, W * 0.6, H * 0.77);
    ctx.quadraticCurveTo(W * 0.85, H * 0.82, W, H * 0.75);
    ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
  }

  function drawPitch(ctx, W, H, accent) {
    ctx.fillStyle = "#1f7a3d"; ctx.fillRect(0, H * 0.62, W, H * 0.38);
    ctx.strokeStyle = "rgba(255,255,255,.65)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, H * 0.62); ctx.lineTo(W, H * 0.62); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(W / 2, H * 0.82, 120, 42, 0, 0, 6.3); ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,.85)";
    ctx.fillRect(W - 90, H * 0.66, 12, H * 0.2); ctx.fillRect(W - 210, H * 0.66, 12, H * 0.2);
    ctx.fillRect(W - 210, H * 0.66, 132, 12);
  }

  function drawSubject(ctx, W, H, kind, t, accent) {
    var cx = W * (0.5 + 0.18 * Math.sin(t * 0.9));
    var cy = H * 0.62 + 26 * Math.sin(t * 2.2);
    ctx.save();
    if (kind === "صاروخ") {
      var ry = H * 0.62 - ((t * 90) % (H * 0.55));
      ctx.translate(cx, ry);
      ctx.fillStyle = "#e8eef7";
      ctx.beginPath(); ctx.moveTo(0, -60); ctx.quadraticCurveTo(26, -10, 20, 50); ctx.lineTo(-20, 50); ctx.quadraticCurveTo(-26, -10, 0, -60); ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-20, 30); ctx.lineTo(-42, 62); ctx.lineTo(-20, 56); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(20, 30); ctx.lineTo(42, 62); ctx.lineTo(20, 56); ctx.closePath(); ctx.fill();
      var flame = 40 + 22 * Math.abs(Math.sin(t * 14));
      var fg = ctx.createLinearGradient(0, 50, 0, 50 + flame);
      fg.addColorStop(0, "rgba(255,220,120,.95)"); fg.addColorStop(1, "rgba(255,90,20,0)");
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(-11, 50); ctx.lineTo(0, 50 + flame); ctx.lineTo(11, 50); ctx.closePath(); ctx.fill();
      for (var tr = 1; tr <= 5; tr++) {
        ctx.globalAlpha = 0.32 - tr * 0.05;
        ctx.beginPath(); ctx.arc((tr % 2 ? 5 : -5) * (tr * 0.4), 60 + tr * 26, 8 - tr, 0, 6.3);
        ctx.fillStyle = "#ffb347"; ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (kind === "قطة") {
      ctx.translate(cx, cy + Math.abs(Math.sin(t * 2.4)) * -46);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.ellipse(0, 10, 46, 34, 0, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(34, -18, 24, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.moveTo(18, -34); ctx.lineTo(24, -58); ctx.lineTo(36, -38); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(40, -36); ctx.lineTo(50, -58); ctx.lineTo(56, -32); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#0b0f14";
      ctx.beginPath(); ctx.arc(42, -20, 3.2, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(30, -20, 3.2, 0, 6.3); ctx.fill();
    } else if (kind === "كرة") {
      var by = H * 0.74 - Math.abs(Math.sin(t * 3)) * 90;
      ctx.translate(W * 0.5 + Math.sin(t * 1.2) * W * 0.3, by);
      ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 6.3); ctx.fill();
      ctx.fillStyle = "#111"; ctx.beginPath(); ctx.arc(0, 0, 11, 0, 6.3); ctx.fill();
    } else if (kind === "لاعب") {
      ctx.translate(cx, cy + 10);
      ctx.fillStyle = accent;
      ctx.fillRect(-16, -60, 32, 56);
      ctx.fillStyle = "#f2c9a0"; ctx.beginPath(); ctx.arc(0, -72, 16, 0, 6.3); ctx.fill();
      ctx.strokeStyle = "#0b0f14"; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-20 - 10 * Math.sin(t * 6), 44); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(22 + 10 * Math.sin(t * 6), 44); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(-30, 44, 12, 0, 6.3); ctx.fill();
      ctx.fillStyle = "#111";
      ctx.beginPath(); ctx.arc(-30, 44, 4.5, 0, 6.3); ctx.fill();
    } else if (kind === "سيارة") {
      ctx.translate(((t * 260) % (W + 300)) - 150, H * 0.76);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.moveTo(-70, 0); ctx.lineTo(-50, -34); ctx.lineTo(30, -34); ctx.lineTo(58, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#0b0f14";
      ctx.beginPath(); ctx.arc(-38, 4, 15, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(34, 4, 15, 0, 6.3); ctx.fill();
    } else {
      ctx.translate(cx, cy);
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, 6.3); ctx.fill();
      ctx.fillStyle = "#0b0f14";
      ctx.beginPath(); ctx.arc(-13, -8, 5, 0, 6.3); ctx.fill();
      ctx.beginPath(); ctx.arc(13, -8, 5, 0, 6.3); ctx.fill();
      ctx.strokeStyle = "#0b0f14"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 4, 16, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    ctx.restore();
  }

  function mapSubject(v) {
    var s = (v || "").toString();
    if (/صاروخ|rocket|مركبة/i.test(s)) return "صاروخ";
    if (/قطة|cat|هر/i.test(s)) return "قطة";
    if (/كرة|ball/i.test(s)) return "كرة";
    if (/لاعب|player|شخص.*ملعب/i.test(s)) return "لاعب";
    if (/سيارة|عربية|car/i.test(s)) return "سيارة";
    if (/شخص|بطل|hero|بنت|ولد|رجل/i.test(s)) return "شخصية";
    return "شخصية";
  }

  function drawShot(ctx, W, H, shot, lt, dur, globalT) {
    var pal = shot.palette && shot.palette.length >= 3 ? shot.palette : ["#0b0f14", "#16324a", "#22d3a6"];
    var accent = pal[2] || "#22d3a6";
    var p = Math.max(0, Math.min(1, lt / dur));
    var pan = shot.motion === "pan_يمين" ? p : shot.motion === "pan_شمال" ? 1 - p : 0.5;
    var shift = pan * W * 1.6;
    var zoom = shot.motion === "zoom_in" ? 1 + p * 0.22 : shot.motion === "zoom_out" ? 1.22 - p * 0.22 : 1;

    ctx.save();
    ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-W / 2, -H / 2);

    vGrad(ctx, W, H, pal[0], pal[1] || pal[0]);
    if (shot.bg === "سماء_ليل" || shot.far === "نجوم") {
      drawStars(ctx, W, H, globalT, shift);
      // سديم
      var neb = ctx.createRadialGradient(W * 0.3 - shift * 0.08, H * 0.35, 20, W * 0.3 - shift * 0.08, H * 0.35, W * 0.45);
      neb.addColorStop(0, "rgba(120,80,220,.28)"); neb.addColorStop(1, "rgba(120,80,220,0)");
      ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H);
      // كواكب
      var planets = [[W * 0.18 - shift * 0.12, H * 0.26, 58, "#e07a5f"], [W * 0.82 - shift * 0.18, H * 0.44, 34, "#81b29a"], [W * 0.62 - shift * 0.1, H * 0.16, 20, "#f2cc8f"]];
      planets.forEach(function (p, i) {
        ctx.beginPath(); ctx.arc(p[0], p[1], p[2], 0, 6.3); ctx.fillStyle = p[3]; ctx.fill();
        ctx.beginPath(); ctx.arc(p[0] - p[2] * 0.3, p[1] - p[2] * 0.3, p[2] * 0.75, 0, 6.3);
        ctx.fillStyle = "rgba(255,255,255,.10)"; ctx.fill();
        if (i === 0) {
          ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(-0.35);
          ctx.strokeStyle = "rgba(255,255,255,.45)"; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.ellipse(0, 0, p[2] * 1.7, p[2] * 0.42, 0, 0, 6.3); ctx.stroke();
          ctx.restore();
        }
      });
    }
    if (shot.bg === "سماء_نهار") {
      ctx.fillStyle = "rgba(255,225,140,.9)";
      ctx.beginPath(); ctx.arc(W * 0.78 - shift * 0.05, H * 0.2, 52, 0, 6.3); ctx.fill();
    }
    if (shot.far === "مدينة" || shot.far === "مدينة_ليل") {
      ctx.save(); ctx.globalAlpha = 0.55;
      drawCity(ctx, W, H * 0.94, globalT, shift * 0.55, true, "#2f8ef7");
      ctx.restore();
      drawCity(ctx, W, H, globalT, shift, shot.far === "مدينة_ليل" || shot.bg === "سماء_ليل", accent);
    }
    if (shot.far === "جبال" || shot.mid === "جبال") drawMountains(ctx, W, H, shift, pal[1] || "#1c3a52");
    if (shot.mid === "غابة") drawTrees(ctx, W, H, shift, "#14532d");
    if (shot.mid === "بحر" || shot.near === "بحر") drawWaves(ctx, W, H, globalT, accent);
    if (shot.mid === "مباني") drawCity(ctx, W, H, globalT, shift, false, accent);
    if (shot.near === "ملعب") drawPitch(ctx, W, H, accent);
    if (shot.near === "أرضية") drawGround(ctx, W, H, "#1f6b3a", "#0f3d22");
    if (shot.near === "طريق") { ctx.fillStyle = "#2b2f36"; ctx.fillRect(0, H * 0.74, W, H * 0.26); }
    var subj = mapSubject(shot.subject);
    if (subj) drawSubject(ctx, W, H, subj, globalT, accent);
    // طبقة قدام داكنة بتتحرك أسرع (إحساس العمق)
    ctx.save();
    ctx.globalAlpha = 0.85; ctx.fillStyle = "rgba(4,8,12,.55)";
    var off = ((pan - 0.5) * W * 1.1);
    ctx.beginPath(); ctx.moveTo(-100 - off, H);
    for (var fx = -100; fx <= W + 200; fx += 90) {
      var fh = 26 + 34 * Math.abs(Math.sin((fx + off) / 120));
      ctx.lineTo(fx - off, H - fh);
    }
    ctx.lineTo(W + 200 - off, H); ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.restore();

    // نص المشهد
    var text = (shot.title || "").slice(0, 48);
    if (text) {
      var fade = Math.min(1, Math.min(lt / 0.45, (dur - lt) / 0.45));
      if (fade > 0) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, fade);
        var fs = Math.max(28, Math.min(54, Math.floor(W / (text.length * 0.72))));
        var bandH = fs * 1.9;
        var g2 = ctx.createLinearGradient(0, H * 0.88 - bandH / 2, 0, H * 0.88 + bandH / 2);
        g2.addColorStop(0, "rgba(0,0,0,0)"); g2.addColorStop(0.35, "rgba(0,0,0,.62)");
        g2.addColorStop(0.75, "rgba(0,0,0,.62)"); g2.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g2; ctx.fillRect(0, H * 0.88 - bandH / 2, W, bandH);
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = "bold " + fs + "px 'Segoe UI', Tahoma, sans-serif";
        ctx.shadowColor = "rgba(0,0,0,.6)"; ctx.shadowBlur = 8;
        ctx.fillStyle = "#ffffff";
        ctx.fillText(text, W / 2, H * 0.88);
        ctx.restore();
      }
    }
    // ترقيم/براندنج
    ctx.save();
    ctx.globalAlpha = 0.6; ctx.fillStyle = "#fff";
    ctx.font = "16px 'Segoe UI', Tahoma, sans-serif"; ctx.textAlign = "left";
    ctx.fillText("لازم AI", 24, H - 22);
    ctx.restore();
  }


  /* ---------- موسيقى بالكود (Web Audio) ---------- */
  function noiseBuffer(ctx, sec) {
    var b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  function playTone(ctx, out, freq, start, dur, type, peak, glideTo) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, start);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, glideTo), start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak || 0.2, start + Math.min(0.04, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(out);
    o.start(start); o.stop(start + dur + 0.02);
  }

  function playWhoosh(ctx, out, start, dur) {
    var src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, dur);
    var bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(500, start);
    bp.frequency.exponentialRampToValueAtTime(3800, start + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(0.22, start + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(start); src.stop(start + dur + 0.02);
  }

  function playHit(ctx, out, start) {
    playTone(ctx, out, 150, start, 0.35, "sine", 0.35, 45);
    var src = ctx.createBufferSource(); src.buffer = noiseBuffer(ctx, 0.12);
    var g = ctx.createGain(); g.gain.setValueAtTime(0.18, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
    var hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 1800;
    src.connect(hp); hp.connect(g); g.connect(out);
    src.start(start); src.stop(start + 0.14);
  }

  function buildMusic(ctx, dest, mood, total, shotCount) {
    var now = ctx.currentTime + 0.08;
    var master = ctx.createGain();
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 6; comp.knee.value = 12;
    master.connect(comp); comp.connect(dest);
    master.gain.setValueAtTime(0.0001, now);
    master.gain.linearRampToValueAtTime(0.8, now + 0.4);
    master.gain.setValueAtTime(0.8, Math.max(now + 0.5, now + total - 1.1));
    master.gain.linearRampToValueAtTime(0.0001, now + total - 0.05);

    var tempo = mood === "سريع" ? 132 : mood === "ملحمي" ? 100 : 76;
    var beat = 60 / tempo;
    var scale = mood === "ملحمي" ? [0, 2, 3, 7, 8, 12] : mood === "سريع" ? [0, 2, 4, 7, 9, 12] : [0, 3, 5, 7, 10, 12];
    var root = mood === "ملحمي" ? 110 : mood === "سريع" ? 146.83 : 130.81;
    var padType = mood === "ملحمي" ? "sawtooth" : "triangle";
    var padGain = mood === "سريع" ? 0.05 : 0.075;

    // باد لكل مشهد + أربيجيو
    var perShot = total / shotCount;
    for (var sh = 0; sh < shotCount; sh++) {
      var t0 = now + sh * perShot;
      var deg = scale[(sh * 2) % scale.length];
      var f0 = root * Math.pow(2, deg / 12);
      var chord = [f0, f0 * 1.5, f0 * 2];
      for (var c = 0; c < chord.length; c++) {
        var o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
        o.type = padType; o.frequency.value = chord[c] * (c === 1 ? 1.002 : 1);
        lp.type = "lowpass"; lp.frequency.value = mood === "سريع" ? 2600 : 1400;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(padGain, t0 + 0.5);
        g.gain.linearRampToValueAtTime(padGain * 0.7, t0 + perShot - 0.2);
        g.gain.linearRampToValueAtTime(0.0001, t0 + perShot + 0.1);
        o.connect(lp); lp.connect(g); g.connect(master);
        o.start(t0); o.stop(t0 + perShot + 0.15);
      }
      // أربيجيو
      var steps = Math.floor(perShot / beat);
      for (var st = 0; st < steps; st++) {
        var note = root * Math.pow(2, scale[(st + sh) % scale.length] / 12) * 2;
        playTone(ctx, master, note, t0 + st * beat, beat * 0.55, mood === "سريع" ? "square" : "sine", mood === "سريع" ? 0.06 : 0.09);
      }
      // صوت تغيير المشهد
      if (sh > 0) { playWhoosh(ctx, master, t0 - 0.18, 0.42); playHit(ctx, master, t0); }
    }
    // جرعة البداية والنهاية
    playHit(ctx, master, now + 0.02);
    playTone(ctx, master, root * 2, now + 0.05, 1.1, "sine", 0.1);
    return { ctx: ctx, master: master, endAt: now + total };
  }

  function inspectBlob(buf) {
    var s = "";
    var bytes = new Uint8Array(buf);
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return {
      hasAudio: /A_OPUS|A_VORBIS|A_AAC/.test(s),
      hasVideo: /V_VP8|V_VP9|V_AV1/.test(s),
      audioCodec: (/A_OPUS/.test(s) ? "opus" : /A_VORBIS/.test(s) ? "vorbis" : null)
    };
  }

  function drawFrame(ctx, W, H, board, t, total) {
    var shots = board.shots || [];
    if (!shots.length) return;
    var per = total / shots.length;
    var idx = Math.min(shots.length - 1, Math.floor(t / per));
    var lt = t - idx * per;
    var shot = shots[idx];
    var trans = 0.35;
    if (idx > 0 && lt < trans) {
      drawShot(ctx, W, H, shots[idx - 1], per, per, t);
      ctx.save(); ctx.globalAlpha = lt / trans; drawShot(ctx, W, H, shot, lt, per, t); ctx.restore();
    } else {
      drawShot(ctx, W, H, shot, lt, per, t);
    }
    // شريط تقدم
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(0, H - 5, W, 5);
    ctx.fillStyle = "#22d3a6"; ctx.fillRect(0, H - 5, W * (t / total), 5);
  }

  async function recordBoard(board, total, W, H, mood) {
    var canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext("2d");
    if (!canvas.captureStream || !window.MediaRecorder) throw new Error("المتصفح ده مش بيدعم التسجيل (MediaRecorder)");
    var stream = canvas.captureStream(30);

    var AC = window.AudioContext || window.webkitAudioContext;
    var actx = null, dest = null, music = null;
    if (AC) {
      try {
        actx = new AC();
        if (actx.state === "suspended") await actx.resume();
        dest = actx.createMediaStreamDestination();
        music = buildMusic(actx, dest, mood || "هادئ", total, (board.shots || []).length || 1);
        dest.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); });
      } catch (e) { actx = null; }
    }
    var mime = "";
    ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].forEach(function (m) {
      if (!mime && window.MediaRecorder.isTypeSupported(m)) mime = m;
    });
    if (!mime) throw new Error("المتصفح مش بيدعم webm");
    var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 3000000 });
    var chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var stopped = new Promise(function (res) { rec.onstop = res; });
    rec.start();
    var t0 = performance.now();
    await new Promise(function (resolve) {
      function frame() {
        var t = (performance.now() - t0) / 1000;
        drawFrame(ctx, W, H, board, Math.min(t, total), total);
        if (t >= total) return resolve();
        requestAnimationFrame(frame);
      }
      frame();
    });
    rec.stop();
    await stopped;
    if (actx) { try { await actx.close(); } catch (e) {} }
    var blob = new Blob(chunks, { type: "video/webm" });
    blob._hadAudio = !!(dest && dest.stream.getAudioTracks().length);
    return blob;
  }

  function fallbackBoard(prompt) {
    var t = (prompt || "فيديو").slice(0, 30);
    return { title: t, shots: [
      { title: t, palette: ["#0b1a2b", "#16324a", "#22d3a6", "#ffffff"], bg: "سماء_ليل", far: "نجوم", mid: "جبال", near: "أرضية", subject: "شخصية", motion: "zoom_in" },
      { title: "بتبدأ الحكاية", palette: ["#2b1030", "#5b1f6b", "#f0a", "#ffffff"], bg: "سماء_ليل", far: "مدينة_ليل", mid: "مفيش", near: "أرضية", subject: "شخصية", motion: "pan_يمين" },
      { title: "لازم AI", palette: ["#0b0f14", "#22d3a6", "#2f8ef7", "#ffffff"], bg: "سماء_نهار", far: "مدينة", mid: "جبال", near: "أرضية", subject: "صاروخ", motion: "pan_شمال" }
    ] };
  }

  async function makeVideo(prompt) {
    if (busy) return;
    setBusy(true);
    addMsg("user", "🎬 فيديو: " + prompt);
    var st = addSys("🎬 بكتب الستوري بورد…");
    var board = null;
    try {
      var raw = "";
      await callFree([
        { role: "system", content: VIDEO_SYS },
        { role: "user", content: prompt }
      ], function (t) { raw += t; });
      board = parseJSON(raw);
    } catch (e) { addSys("المحرك مش راضي يرد، هستخدم ستوري بورد جاهز.", true); }
    if (!board || !board.shots || !board.shots.length) board = fallbackBoard(prompt);
    board.shots = board.shots.slice(0, 5);

    var mood = board.mood || "هادئ";
    var total = Math.max(10, Math.min(15, board.shots.length * 3.4));
    st.textContent = "🎥 بسجّل " + Math.round(total) + " ثانية (1280×720)…";
    var blob;
    try { blob = await recordBoard(board, total, 1280, 720, mood); }
    catch (e) { st.remove(); addSys("التسجيل فشل: " + (e.message || e), true); setBusy(false); return; }
    st.remove();
    if (!blob || blob.size < 20000) {
      addSys("الفيديو طلع فاضي أو صغير أوي (" + (blob ? blob.size : 0) + " بايت). المتصفح مش قادر يسجل هنا.", true);
      setBusy(false); return;
    }
    var info = { hasAudio: false, hasVideo: false, audioCodec: null };
    try {
      var head = await blob.slice(0, Math.min(blob.size, 400000)).arrayBuffer();
      info = inspectBlob(head);
    } catch (e) {}
    var url = URL.createObjectURL(blob);
    var wrap = el("div", "msg bot");
    var facts = "صوت: " + (info.hasAudio ? "موجود (" + (info.audioCodec || "opus") + ")" : "مفيش") + " • فيديو: " + (info.hasVideo ? "موجود" : "مفيش") + " • " + Math.round(total) + " ثانية • " + Math.round(blob.size / 1024) + " كيلو";
    wrap.appendChild(el("div", "bubble", "اتفضل الفيديو 🎬 " + (board.title ? "«" + board.title + "» " : "") + "— " + board.shots.length + " مشاهد، موسيقى " + mood + ".\n" + facts + "\n(أنيميشن وموسيقى بالكود، مش فيديو AI)"));
    var vw = el("div", "imgwrap");
    var v = document.createElement("video");
    v.src = url; v.controls = true; v.autoplay = true; v.loop = true; v.playsInline = true;
    vw.appendChild(v);
    var dl = el("a", "mini", "⬇ حمّل الفيديو webm");
    dl.href = url; dl.download = "lazem-video.webm";
    vw.appendChild(dl);
    wrap.appendChild(vw);
    chatEl.appendChild(wrap);
    scrollDown();
    history.push({ role: "user", content: "🎬 فيديو: " + prompt }, { role: "assistant", content: "عملتلك فيديو متحرك عن: " + prompt });
    saveChat();
    setBusy(false);
  }

  /* ---------- المحركات ---------- */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function countdownBubble(seconds, label) {
    var b = addSys(label || "استنى شوية…");
    var left = Math.ceil(seconds);
    var t = setInterval(function () {
      left--;
      if (left <= 0) { clearInterval(t); b.remove(); return; }
      b.textContent = (label || "المحرك المجاني مستني") + " " + left + " ثانية…";
    }, 1000);
    return t;
  }

  async function callFree(messages, onToken) {
    var attempts = 0;
    var finish = "";
    while (attempts < 2) {
      attempts++;
      var wait = cooldownUntil - Date.now();
      if (wait > 0) {
        countdownBubble(wait / 1000, "المحرك المجاني مستني");
        await sleep(wait);
      }
      var res;
      try {
        res = await fetch(FREE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model: FREE_MODEL, stream: true, messages: messages })
        });
      } catch (e) {
        if (attempts >= 2) throw new Error("مفيش اتصال بالنت أو السيرفر مش راضي يرد.");
        await sleep(1500); continue;
      }
      if (res.ok && res.body && res.body.getReader) {
        var reader = res.body.getReader(), dec = new TextDecoder(), buf = "";
        while (true) {
          var chunk = await reader.read();
          if (chunk.done) break;
          buf += dec.decode(chunk.value, { stream: true });
          var idx;
          while ((idx = buf.indexOf("\n")) >= 0) {
            var line = buf.slice(0, idx).trim();
            buf = buf.slice(idx + 1);
            if (line.indexOf("data:") !== 0) continue;
            var payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              var j = JSON.parse(payload);
              var ch = (j.choices && j.choices[0]) || {};
              var t = (ch.delta && ch.delta.content) || "";
              if (ch.finish_reason) finish = ch.finish_reason;
              if (t) onToken(t);
            } catch (e) {}
          }
        }
        return finish;
      }
      var bodyText = "";
      try { bodyText = await res.text(); } catch (e) {}
      var info = null;
      try { info = JSON.parse(bodyText); } catch (e) {}
      var ra = parseInt(res.headers.get("retry-after") || "0", 10);
      if (!ra && info && info.error && info.error.retry_after) ra = parseInt(info.error.retry_after, 10);
      if (!ra) ra = 45;
      if (res.status === 402 || res.status === 429) {
        cooldownUntil = Date.now() + (ra + 2) * 1000;
        if (attempts >= 2) throw new Error("المحرك المجاني بيسمح برد واحد كل " + ra + " ثانية. استنى " + ra + " ثانية وجرّب تاني، أو حط مفتاح Gemini من ⚙️.");
        continue;
      }
      throw new Error("المحرك المجاني رد بخطأ (" + res.status + "). جرّب تاني بعد شوية.");
    }
  }

  async function callGemini(key, messages, onToken) {
    var contents = messages.filter(function (m) { return m.role !== "system"; })
      .map(function (m) { return { role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }; });
    var url = "https://generativelanguage.googleapis.com/v1beta/models/" + GEMINI_MODEL +
      ":streamGenerateContent?alt=sse&key=" + encodeURIComponent(key);
    var res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: contents,
        generationConfig: { temperature: 0.9, maxOutputTokens: 4096 }
      })
    });
    if (!res.ok) {
      var t = "";
      try { t = await res.text(); } catch (e) {}
      var msg = "خطأ من Gemini (" + res.status + ")";
      try { var j = JSON.parse(t); if (j.error && j.error.message) msg += ": " + j.error.message; } catch (e) {}
      throw new Error(msg);
    }
    var reader = res.body.getReader(), dec = new TextDecoder(), buf = "";
    var finish = "";
    while (true) {
      var c = await reader.read();
      if (c.done) break;
      buf += dec.decode(c.value, { stream: true });
      var i;
      while ((i = buf.indexOf("\n")) >= 0) {
        var line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (line.indexOf("data:") !== 0) continue;
        var p = line.slice(5).trim();
        if (!p || p === "[DONE]") continue;
        try {
          var jj = JSON.parse(p);
          var cand = (jj.candidates && jj.candidates[0]) || {};
          if (cand.finishReason === "MAX_TOKENS") finish = "length";
          var parts = (cand.content && cand.content.parts) || [];
          parts.forEach(function (pt) { if (pt.text) onToken(pt.text); });
        } catch (e) {}
      }
    }
    return finish;
  }

  /* ---------- الحلقة الرئيسية ---------- */
  function setBusy(v) {
    busy = v;
    sendBtn.disabled = v;
    sendBtn.innerHTML = v ? 'بيبص…<span class="spin"></span>' : "إرسال";
  }

  async function ask(text) {
    if (busy) return;
    setBusy(true);
    inputEl.value = "";

    if (/^(ارسم|ارسملي|ارسملّي|ارسملنا|صمم صورة|اعمل صورة|صورلي|صورة\s*[:：])/.test(text)) {
      setBusy(false);
      drawSVG(text.replace(/^(ارسملي|ارسملّي|ارسم|صورلي|صمم صورة|اعمل صورة)\s*/, "") || text);
      return;
    }

    addMsg("user", text);
    history.push({ role: "user", content: text });
    saveChat();

    var bubble = addMsg("bot", "");
    bubble.innerHTML = '<span class="spin"></span>';
    var acc = "";
    var first = true;
    var key = localStorage.getItem(KEY_STORE) || "";

    function onToken(t) {
      if (first) { bubble.textContent = ""; first = false; }
      acc += t;
      bubble.textContent = acc;
      scrollDown();
    }

    var kc = knowledgeContext(text);
    var sysWithMemory = SYSTEM + (kc ? "\n\nملاحظات اتعلمتها في كورسات قبل كده (استخدمها لو ليها علاقة بالسؤال):\n" + kc : "");
    var msgs = [{ role: "system", content: sysWithMemory }].concat(history.slice(-14));
    try {
      var finish = "";
      if (key) {
        brainBadge.textContent = "Gemini";
        try { finish = await callGemini(key, msgs, onToken); }
        catch (e) {
          addSys("مفتاح Gemini مشتغلش (" + e.message + ")، هرجع للمحرك المجاني.", true);
          brainBadge.textContent = "محرك مجاني";
          acc = ""; first = true;
          finish = await callFree(msgs, onToken);
        }
      } else {
        brainBadge.textContent = "محرك مجاني";
        finish = await callFree(msgs, onToken);
      }

      // لو الرد اتقطع (طول التوكنز) نكمل تلقائيًا مرة أو مرتين
      var guard = 0;
      while (finish === "length" && guard < 2) {
        guard++;
        addSys("الرد طويل فاتقطع، بكمّل…");
        var contMsgs = msgs.concat([
          { role: "assistant", content: acc },
          { role: "user", content: "كمّل من غير أي مقدمات ومن غير ما تعيد اللي كتبته، من النقطة اللي وقفت عندها بالظبط." }
        ]);
        var before = acc.length;
        finish = key ? await callGemini(key, contMsgs, onToken) : await callFree(contMsgs, onToken);
        if (acc.length === before) break;
      }
      if (!acc.trim()) { bubble.textContent = "مفيش رد جاي من المحرك. جرّب تاني."; }
      else {
        bubble.parentNode.remove();
        var rendered = renderBot(acc);
        history.push({ role: "assistant", content: acc });
        saveChat();
        speak(acc);
      }
    } catch (e) {
      bubble.parentNode.remove();
      addSys("حصلت مشكلة: " + (e.message || e), true);
      history.pop();
    } finally {
      setBusy(false);
      inputEl.focus();
    }
  }

  formEl.addEventListener("submit", function (ev) {
    ev.preventDefault();
    var text = inputEl.value.trim();
    if (!text) return;
    if (searchMode) { searchMode = false; document.getElementById("btnSearch").classList.remove("on"); inputEl.placeholder = "اكتب سؤالك هنا…"; inputEl.value = ""; runSearch(text); return; }
    if (drawMode) { drawMode = false; document.getElementById("btnDraw").classList.remove("on"); inputEl.placeholder = "اكتب سؤالك هنا…"; inputEl.value = ""; drawSVG(text); return; }
    if (levelMode) { levelMode = false; inputEl.placeholder = "اكتب سؤالك هنا…"; inputEl.value = ""; runLevelTest(text); return; }
    if (courseMode) { courseMode = false; inputEl.placeholder = "اكتب سؤالك هنا…"; inputEl.value = ""; startCourse(text); return; }
    if (videoMode) { videoMode = false; inputEl.placeholder = "اكتب سؤالك هنا…"; inputEl.value = ""; makeVideo(text); return; }
    ask(text);
  });

  var btnSearch = $("btnSearch"), btnDraw = $("btnDraw");
  btnSearch.addEventListener("click", function () {
    searchMode = !searchMode; drawMode = false;
    btnSearch.classList.toggle("on", searchMode);
    btnDraw.classList.remove("on");
    inputEl.placeholder = searchMode ? "اكتب اللي عايز تدور عليه…" : "اكتب سؤالك هنا…";
    inputEl.focus();
  });
  btnDraw.addEventListener("click", function () {
    if (inputEl.value.trim()) { var t = inputEl.value.trim(); inputEl.value = ""; drawSVG(t); return; }
    drawMode = !drawMode; searchMode = false;
    btnDraw.classList.toggle("on", drawMode);
    btnSearch.classList.remove("on");
    inputEl.placeholder = drawMode ? "اوصف الرسمة…" : "اكتب سؤالك هنا…";
    inputEl.focus();
  });

  Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (c) {
    c.addEventListener("click", function () {
      if (c.dataset.search) {
        searchMode = true; drawMode = false;
        $("btnSearch").classList.add("on"); $("btnDraw").classList.remove("on");
        inputEl.placeholder = "اكتب اللي عايز تدور عليه…"; inputEl.focus(); return;
      }
      if (c.dataset.draw) { drawSVG(c.dataset.draw); return; }
      if (c.dataset.course) {
        courseMode = true; searchMode = false; drawMode = false; levelMode = false; videoMode = false;
        inputEl.placeholder = "اكتب الموضوع اللي عايز تذاكره (مثلاً: البرمجة)…"; inputEl.focus(); return;
      }
      if (c.dataset.video) {
        videoMode = true; searchMode = false; drawMode = false; levelMode = false; courseMode = false;
        inputEl.placeholder = "اوصف الفيديو اللي عايزه…"; inputEl.focus(); return;
      }
      if (c.dataset.level) {
        levelMode = true; searchMode = false; drawMode = false;
        $("btnSearch").classList.remove("on"); $("btnDraw").classList.remove("on");
        inputEl.placeholder = "اكتب حرف أو كلمة للاختبار…"; inputEl.focus(); return;
      }
      ask(c.dataset.prompt);
    });
  });

  /* ---------- الإعدادات ---------- */
  var sheet = $("settings");
  $("btnSettings").addEventListener("click", function () {
    $("keyInput").value = localStorage.getItem(KEY_STORE) || "";
    $("voiceToggle").checked = voiceOn;
    sheet.classList.remove("hidden");
  });
  $("btnSave").addEventListener("click", function () {
    var k = $("keyInput").value.trim();
    if (k) localStorage.setItem(KEY_STORE, k); else localStorage.removeItem(KEY_STORE);
    voiceOn = $("voiceToggle").checked;
    localStorage.setItem(VOICE_STORE, voiceOn ? "1" : "0");
    brainBadge.textContent = k ? "Gemini" : "محرك مجاني";
    sheet.classList.add("hidden");
    addSys(k ? "تم حفظ المفتاح في المتصفح. الردود دلوقتي من Gemini." : "المحرك المجاني شغال، من غير مفتاح.");
  });
  $("btnClear").addEventListener("click", function () {
    history = []; localStorage.removeItem(CHAT_STORE);
    chatEl.innerHTML = "";
    sheet.classList.add("hidden");
    addMsg("bot", "بدأنا من جديد ✨");
  });
  sheet.addEventListener("click", function (e) { if (e.target === sheet) sheet.classList.add("hidden"); });

  /* ---------- بداية ---------- */
  restoreChat();
  if (localStorage.getItem(KEY_STORE)) brainBadge.textContent = "Gemini";
  if (!SR) micBtn.title = "المتصفح ده مش بيدعم المايك";
  if (!window.speechSynthesis) limitsEl.textContent += " (المتصفح ده مش بيدعم النطق)";
})();
