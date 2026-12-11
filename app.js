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


  /* ---------- فيديو بالكود ---------- */
  function drawScene(ctx, t, w, h, spec) {
    var pal = spec.palette && spec.palette.length >= 2 ? spec.palette : ["#0b0f14", "#22d3a6", "#2f8ef7"];
    var g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, pal[0]);
    g.addColorStop(1, pal[1] || pal[0]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    var n = 9;
    for (var i = 0; i < n; i++) {
      var ph = i * 0.7;
      var x = (w / 2) + Math.cos(t * 0.9 + ph) * (w * 0.32) * (0.5 + 0.5 * Math.sin(t * 0.5 + i));
      var y = (h / 2) + Math.sin(t * 1.1 + ph) * (h * 0.3);
      var r = 14 + (i % 4) * 9 + Math.sin(t * 2 + i) * 4;
      ctx.beginPath();
      if (spec.pattern === "مربعات") ctx.rect(x - r, y - r, r * 2, r * 2);
      else if (spec.pattern === "مثلثات") { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y + r); ctx.lineTo(x - r, y + r); ctx.closePath(); }
      else ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = pal[(i % (pal.length - 1)) + 1] || "#ffffff";
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 1.5 + i);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    var title = (spec.title || "لازم AI").slice(0, 40);
    var size = Math.max(22, Math.min(46, Math.floor(w / (title.length * 0.62))));
    ctx.font = "bold " + size + "px 'Segoe UI', Tahoma, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    var pop = Math.min(1, t / 0.8);
    ctx.globalAlpha = pop;
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.fillText(title, w / 2 + 2, h / 2 + 2);
    ctx.fillStyle = "#ffffff";
    ctx.fillText(title, w / 2, h / 2);

    ctx.globalAlpha = 0.75;
    ctx.font = "14px 'Segoe UI', Tahoma, sans-serif";
    ctx.fillStyle = "#ffffff";
    ctx.fillText("لازم AI", w - 46, h - 18);
    ctx.globalAlpha = 1;
  }

  async function recordScene(spec, seconds) {
    var canvas = document.createElement("canvas");
    canvas.width = 640; canvas.height = 360;
    var ctx = canvas.getContext("2d");
    if (!canvas.captureStream || !window.MediaRecorder) throw new Error("المتصفح ده مش بيدعم التسجيل (MediaRecorder)");
    var stream = canvas.captureStream(30);
    var mime = "";
    ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].forEach(function (m) {
      if (!mime && window.MediaRecorder.isTypeSupported(m)) mime = m;
    });
    if (!mime) throw new Error("المتصفح مش بيدعم webm");
    var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2500000 });
    var chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var stopped = new Promise(function (res) { rec.onstop = res; });
    rec.start();
    var t0 = performance.now();
    await new Promise(function (resolve) {
      function frame() {
        var t = (performance.now() - t0) / 1000;
        drawScene(ctx, t, canvas.width, canvas.height, spec);
        if (t >= seconds) return resolve();
        requestAnimationFrame(frame);
      }
      frame();
    });
    rec.stop();
    await stopped;
    return new Blob(chunks, { type: "video/webm" });
  }

  async function makeVideo(prompt) {
    if (busy) return;
    setBusy(true);
    addMsg("user", "🎬 فيديو: " + prompt);
    var st = addSys("🎬 بجهز المشهد…");
    var spec = { title: prompt.slice(0, 30), palette: ["#0b0f14", "#22d3a6", "#2f8ef7"], pattern: "دوائر" };
    try {
      var raw = "";
      await callFree([
        { role: "system", content: 'انت مصمم مشاهد متحركة. هتاخد وصف وترجع JSON فقط بالشكل {"title":"عنوان قصير بالعربي","palette":["#لون1","#لون2","#لون3"],"pattern":"دوائر" أو "مربعات" أو "مثلثات"} من غير أي كلام تاني.' },
        { role: "user", content: prompt }
      ], function (t) { raw += t; });
      var d = parseJSON(raw);
      if (d && d.title) spec = d;
    } catch (e) { addSys("المحرك مش راضي يرد، هستخدم مشهد جاهز.", true); }

    st.textContent = "🎥 بسجّل 6 ثواني فيديو…";
    var blob;
    try {
      blob = await recordScene(spec, 6);
    } catch (e) {
      st.remove();
      addSys("التسجيل فشل: " + (e.message || e), true);
      setBusy(false);
      return;
    }
    st.remove();
    if (!blob || blob.size < 5000) {
      addSys("الفيديو طلع فاضي (حجم " + (blob ? blob.size : 0) + " بايت). المتصفح مش قادر يسجل هنا.", true);
      setBusy(false);
      return;
    }
    var url = URL.createObjectURL(blob);
    var wrap = el("div", "msg bot");
    wrap.appendChild(el("div", "bubble", "اتفضل الفيديو 🎬 (" + Math.round(blob.size / 1024) + " كيلو، 6 ثواني)"));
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
