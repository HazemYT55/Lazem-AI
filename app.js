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
  var sendBtn = $("btnSend"), micBtn = $("btnMic"), imgBtn = $("btnImage");
  var brainBadge = $("brainBadge"), limitsEl = $("limits");

  var history = [];          // {role:'user'|'assistant', content:string}
  var busy = false;
  var imageMode = false;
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
    imageMode = false; imgBtn.classList.remove("on");
    inputEl.value = "";

    if (/^(ارسم|ارسملي|ارسملّي|ارسملنا|صمم صورة|اعمل صورة|صورلي|صورة\s*[:：])/.test(text)) {
      makeImage(text.replace(/^(ارسملي|ارسملّي|ارسم|صورلي|صمم صورة|اعمل صورة)\s*/,"") || text);
      setBusy(false);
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

    var msgs = [{ role: "system", content: SYSTEM }].concat(history.slice(-14));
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
    if (imageMode) { imageMode = false; imgBtn.classList.remove("on"); addMsg("user", text); makeImage(text); inputEl.value = ""; return; }
    ask(text);
  });

  imgBtn.addEventListener("click", function () {
    imageMode = !imageMode;
    imgBtn.classList.toggle("on", imageMode);
    inputEl.placeholder = imageMode ? "اوصف الصورة اللي عايزها…" : "اكتب سؤالك هنا…";
    inputEl.focus();
  });

  Array.prototype.forEach.call(document.querySelectorAll(".chip"), function (c) {
    c.addEventListener("click", function () {
      if (c.dataset.image) { addMsg("user", c.dataset.image); makeImage(c.dataset.image); return; }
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
