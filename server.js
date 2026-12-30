'use strict';

/*
 * kersan - a private chat room for exactly two devices.
 * One Node process, one dependency (ws). The whole client is inlined below.
 */

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');

/* ------------------------------------------------------------------ */
/* embedded assets (filled in by build.js)                             */
/* ------------------------------------------------------------------ */

const PAGE = "<!DOCTYPE html>\n<html lang=\"ar\" dir=\"rtl\">\n<head>\n<meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1, viewport-fit=cover\">\n<meta name=\"theme-color\" content=\"#075E54\">\n<meta name=\"mobile-web-app-capable\" content=\"yes\">\n<meta name=\"apple-mobile-web-app-capable\" content=\"yes\">\n<meta name=\"apple-mobile-web-app-status-bar-style\" content=\"black-translucent\">\n<meta name=\"apple-mobile-web-app-title\" content=\"kersan\">\n<title>kersan</title>\n<link rel=\"manifest\" href=\"/manifest.webmanifest\">\n<link rel=\"icon\" type=\"image/png\" sizes=\"192x192\" href=\"/icon-192.png\">\n<link rel=\"apple-touch-icon\" href=\"/apple-touch-icon.png\">\n<style>\n  :root{\n    --teal:#075E54;\n    --teal-light:#128C7E;\n    --bg:#ECE5DD;\n    --bubble-me:#DCF8C6;\n    --bubble-them:#FFFFFF;\n    --meta:#667781;\n    --tick:#34B7F1;\n    --safe-b: env(safe-area-inset-bottom, 0px);\n  }\n  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\n  html,body{height:100%}\n  body{\n    margin:0;\n    font-family:-apple-system,BlinkMacSystemFont,\"Segoe UI\",Roboto,\"Helvetica Neue\",Arial,\"Noto Sans Arabic\",\"Noto Naskh Arabic\",sans-serif;\n    background:var(--bg);\n    color:#111;\n    overflow:hidden;\n  }\n  .hidden{display:none !important}\n  .screen{height:100%;display:flex;flex-direction:column}\n\n  /* ---------- join ---------- */\n  #join{\n    background:linear-gradient(160deg,#075E54 0%,#0b7266 55%,#0e8a7a 100%);\n    align-items:center;justify-content:center;padding:24px;overflow-y:auto;\n  }\n  #join .card{\n    width:100%;max-width:380px;background:#fff;border-radius:16px;\n    padding:22px 20px 18px;box-shadow:0 18px 40px rgba(0,0,0,.28);\n  }\n  #join .brand{\n    font-size:34px;font-weight:700;letter-spacing:.5px;color:var(--teal);\n    text-align:center;margin:2px 0 2px;line-height:1.1;\n  }\n  #join .sub{\n    text-align:center;color:#5a6b70;font-size:13px;margin:0 0 18px;\n  }\n  #join label{display:block;font-size:13px;color:#3f5158;margin:12px 0 6px;font-weight:600}\n  #join input{\n    width:100%;padding:13px 14px;border:1.5px solid #d7dfe2;border-radius:10px;\n    font-size:16px;background:#f7fafa;outline:none;font-family:inherit;color:#111;\n  }\n  #join input:focus{border-color:var(--teal-light);background:#fff}\n  #join button{\n    width:100%;margin-top:18px;padding:14px;border:0;border-radius:10px;\n    background:var(--teal);color:#fff;font-size:17px;font-weight:700;\n    font-family:inherit;cursor:pointer;\n  }\n  #join button:active{background:#064b43}\n  #join button[disabled]{opacity:.6}\n  #join .note{\n    font-size:12.5px;color:#6b7c82;line-height:1.6;margin:16px 0 0;\n    border-top:1px solid #eef2f3;padding-top:12px;\n  }\n  #join .err{\n    color:#c0392b;font-size:13px;margin:12px 0 0;min-height:18px;line-height:1.5;font-weight:600;\n  }\n\n  /* ---------- chat ---------- */\n  #chat{background:var(--bg)}\n  #chat header{\n    background:var(--teal);color:#fff;padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px;\n    display:flex;flex-direction:column;gap:2px;flex:0 0 auto;\n    box-shadow:0 1px 4px rgba(0,0,0,.2);z-index:5;\n  }\n  #chat header .top{display:flex;align-items:center;gap:10px}\n  #chat header .avatar{\n    width:36px;height:36px;border-radius:50%;background:rgba(255,255,255,.18);\n    display:flex;align-items:center;justify-content:center;font-size:17px;font-weight:700;\n    flex:0 0 auto;\n  }\n  #chat header .wordmark{font-size:20px;font-weight:700;letter-spacing:.6px;line-height:1.1}\n  #chat header #leaveBtn{\n    margin-inline-start:auto;border:0;background:transparent;color:#dff1ee;\n    font-size:17px;padding:6px 8px;cursor:pointer;border-radius:50%;line-height:1;\n  }\n  #chat header #leaveBtn:active{background:rgba(255,255,255,.15)}\n  #chat header .status{\n    font-size:11.5px;color:#c9e7e2;margin-inline-start:46px;margin-top:-2px;min-height:15px;\n  }\n  #chat header .status.typing{color:#a9f0c1;font-weight:600}\n\n  #msgs{\n    flex:1 1 auto;overflow-y:auto;overflow-x:hidden;padding:10px 10px 6px;\n    display:flex;flex-direction:column;gap:2px;\n    background-image:radial-gradient(rgba(0,0,0,.035) 1px,transparent 1px);\n    background-size:18px 18px;\n    -webkit-overflow-scrolling:touch;\n  }\n  .day{\n    align-self:center;background:rgba(255,255,255,.85);color:#54656f;\n    font-size:11.5px;padding:4px 10px;border-radius:8px;margin:8px 0 6px;\n    box-shadow:0 1px 1px rgba(0,0,0,.08);flex:0 0 auto;\n  }\n  .row{display:flex;width:100%;flex:0 0 auto}\n  .row.me{justify-content:flex-end}\n  .row.them{justify-content:flex-start}\n  .msg{\n    max-width:80%;padding:5px 8px 6px;border-radius:9px;\n    box-shadow:0 1px 1px rgba(0,0,0,.13);position:relative;\n    font-size:15.5px;line-height:1.4;\n  }\n  .msg.me{background:var(--bubble-me);border-top-right-radius:3px}\n  .msg.them{background:var(--bubble-them);border-top-left-radius:3px}\n  .msg .text{\n    white-space:pre-wrap;overflow-wrap:break-word;word-break:break-word;\n    text-align:start;unicode-bidi:plaintext;\n  }\n  .msg .meta{\n    display:flex;align-items:center;justify-content:flex-end;gap:4px;\n    font-size:10.5px;color:var(--meta);margin-top:2px;line-height:1;\n    direction:ltr;\n  }\n  .msg .ticks{font-size:11px;letter-spacing:-2px;color:var(--meta)}\n  .msg .ticks.read{color:var(--tick)}\n  .msg .who{\n    font-size:11.5px;font-weight:700;color:#0a7d6b;margin-bottom:2px;\n  }\n\n  /* ---------- composer ---------- */\n  #composer{\n    flex:0 0 auto;display:flex;align-items:flex-end;gap:6px;\n    padding:7px 8px calc(7px + var(--safe-b));\n    background:#f0f0f0;border-top:1px solid #dcdcdc;\n  }\n  #composer textarea{\n    flex:1 1 auto;resize:none;border:0;border-radius:20px;padding:10px 14px;\n    font-size:16px;font-family:inherit;line-height:1.35;max-height:120px;\n    background:#fff;outline:none;color:#111;\n  }\n  #composer .icon-btn{\n    flex:0 0 auto;width:42px;height:42px;border:0;border-radius:50%;background:transparent;\n    font-size:22px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;\n  }\n  #composer .icon-btn:active{background:#e2e2e2}\n  #composer #sendBtn{\n    flex:0 0 auto;width:44px;height:44px;border:0;border-radius:50%;\n    background:var(--teal-light);color:#fff;font-size:19px;cursor:pointer;\n    display:flex;align-items:center;justify-content:center;\n  }\n  #composer #sendBtn:active{background:#0d6f63}\n\n  /* ---------- emoji ---------- */\n  #picker{\n    position:fixed;left:0;right:0;bottom:calc(56px + var(--safe-b));\n    background:#fff;border-top:1px solid #e3e3e3;z-index:20;\n    box-shadow:0 -6px 18px rgba(0,0,0,.12);\n    max-height:44vh;display:flex;flex-direction:column;\n  }\n  #picker .tabs{\n    display:flex;overflow-x:auto;border-bottom:1px solid #eee;flex:0 0 auto;\n    scrollbar-width:none;\n  }\n  #picker .tabs::-webkit-scrollbar{display:none}\n  #picker .tab{\n    flex:0 0 auto;border:0;background:transparent;font-size:19px;padding:9px 11px;\n    cursor:pointer;opacity:.55;border-bottom:2px solid transparent;\n  }\n  #picker .tab.on{opacity:1;border-bottom-color:var(--teal-light)}\n  #picker .grid{\n    overflow-y:auto;padding:6px 8px 10px;\n    display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:2px;\n  }\n  #picker .grid button{\n    border:0;background:transparent;font-size:26px;padding:5px 0;border-radius:8px;cursor:pointer;\n    line-height:1.15;\n  }\n  #picker .grid button:active{background:#eef6f4}\n\n  #toast{\n    position:fixed;left:50%;transform:translateX(-50%);\n    bottom:calc(76px + var(--safe-b));background:rgba(0,0,0,.82);color:#fff;\n    font-size:13px;padding:9px 16px;border-radius:20px;z-index:40;\n    opacity:0;transition:opacity .2s;pointer-events:none;max-width:88vw;text-align:center;\n  }\n  #toast.show{opacity:1}\n\n  /* ---------- refused ---------- */\n  #refused{\n    background:linear-gradient(160deg,#3a1010 0%,#5a1a1a 100%);color:#fff;\n    align-items:center;justify-content:center;padding:28px;text-align:center;\n  }\n  #refused .big{font-size:44px;margin-bottom:10px}\n  #refused h2{font-size:20px;margin:0 0 12px;font-weight:700}\n  #refused p{font-size:14.5px;line-height:1.8;color:#f0d8d8;margin:0;max-width:340px}\n  #refused button{\n    margin-top:22px;padding:12px 22px;border:1px solid rgba(255,255,255,.45);border-radius:10px;\n    background:transparent;color:#fff;font-family:inherit;font-size:15px;cursor:pointer;\n  }\n</style>\n</head>\n<body>\n\n<section id=\"join\" class=\"screen\">\n  <div class=\"card\">\n    <div class=\"brand\">kersan</div>\n    <p class=\"sub\">غرفة خاصة لجهازين</p>\n    <form id=\"joinForm\" autocomplete=\"off\">\n      <label for=\"nameInput\">اسمك</label>\n      <input id=\"nameInput\" name=\"name\" type=\"text\" maxlength=\"24\" placeholder=\"اكتب اسمك\" autocomplete=\"off\" dir=\"auto\">\n      <label for=\"pwInput\">كلمة السر</label>\n      <input id=\"pwInput\" name=\"pw\" type=\"password\" placeholder=\"كلمة سر الغرفة\" autocomplete=\"off\" dir=\"ltr\">\n      <button id=\"joinBtn\" type=\"submit\">دخول</button>\n      <p id=\"joinErr\" class=\"err\"></p>\n      <p class=\"note\">الغرفة بتاخد جهازين بس: انت والشخص التاني. أول جهازين بس هيدخلوا، وأي جهاز تالت هيترفض.</p>\n    </form>\n  </div>\n</section>\n\n<section id=\"chat\" class=\"screen hidden\">\n  <header>\n    <div class=\"top\">\n      <div class=\"avatar\">ك</div>\n      <div class=\"wordmark\">kersan</div>\n      <button type=\"button\" id=\"leaveBtn\" aria-label=\"خروج\">✕</button>\n    </div>\n    <div class=\"status\" id=\"statusLine\">بنتواصل…</div>\n  </header>\n  <main id=\"msgs\"></main>\n  <form id=\"composer\" autocomplete=\"off\">\n    <button type=\"button\" class=\"icon-btn\" id=\"emojiBtn\" aria-label=\"ايموشن\">🙂</button>\n    <textarea id=\"msgInput\" rows=\"1\" placeholder=\"اكتب رسالة\" dir=\"auto\" enterkeyhint=\"send\"></textarea>\n    <button type=\"submit\" id=\"sendBtn\" aria-label=\"إرسال\">➤</button>\n  </form>\n  <div id=\"picker\" class=\"hidden\">\n    <div class=\"tabs\" id=\"pickerTabs\"></div>\n    <div class=\"grid\" id=\"pickerGrid\"></div>\n  </div>\n</section>\n\n<section id=\"refused\" class=\"screen hidden\">\n  <div class=\"big\">🔒</div>\n  <h2>الغرفة مليانة</h2>\n  <p id=\"refusedText\">الغرفة فيها جهازين خلاص. اقفل التطبيق على واحد منهم وجرب تاني.</p>\n  <button type=\"button\" id=\"refusedReset\">ادخل بحساب تاني</button>\n</section>\n\n<div id=\"toast\"></div>\n\n<script>\n(function(){\n  \"use strict\";\n\n  var $ = function(s){ return document.querySelector(s); };\n  var msgsEl = $('#msgs');\n  var statusLine = $('#statusLine');\n\n  var me = { token:'', sid:'', name:'' };\n  var msgs = [];\n  var peerName = '';\n  var peerOnline = false;\n  var ws = null;\n  var reconnectDelay = 800;\n  var peerTypingUntil = 0;\n  var typingSent = false;\n  var typingResetTimer = null;\n  var hasRenderedOnce = false;\n\n  /* ---------------- storage ---------------- */\n  function lsGet(k){ try{ return localStorage.getItem(k) || ''; }catch(e){ return ''; } }\n  function lsSet(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }\n  function lsDel(k){ try{ localStorage.removeItem(k); }catch(e){} }\n\n  function loadMsgs(){\n    try{\n      var raw = localStorage.getItem('kersan.msgs');\n      var arr = raw ? JSON.parse(raw) : [];\n      return Array.isArray(arr) ? arr.filter(validMsg) : [];\n    }catch(e){ return []; }\n  }\n  function saveMsgs(){\n    try{\n      var keep = msgs.slice(-600);\n      localStorage.setItem('kersan.msgs', JSON.stringify(keep));\n    }catch(e){}\n  }\n  function validMsg(m){\n    return m && typeof m.id === 'string' && typeof m.sid === 'string' &&\n      typeof m.text === 'string' && typeof m.ts === 'number';\n  }\n\n  /* ---------------- helpers ---------------- */\n  function pad(n){ return n < 10 ? '0' + n : '' + n; }\n  function hhmm(ts){\n    var d = new Date(ts);\n    return pad(d.getHours()) + ':' + pad(d.getMinutes());\n  }\n  function dayKey(ts){\n    var d = new Date(ts);\n    return d.getFullYear() + '-' + pad(d.getMonth()+1) + '-' + pad(d.getDate());\n  }\n  function dayLabel(ts){\n    var d = new Date(ts), n = new Date();\n    var k = dayKey(ts);\n    if (k === dayKey(n.getTime())) return 'اليوم';\n    var y = new Date(n.getTime() - 86400000);\n    if (k === dayKey(y.getTime())) return 'أمس';\n    try{\n      return d.toLocaleDateString('ar-EG', { day:'numeric', month:'long', year:'numeric' });\n    }catch(e){\n      return k;\n    }\n  }\n  function toast(msg){\n    var t = $('#toast');\n    t.textContent = msg;\n    t.classList.add('show');\n    clearTimeout(t._t);\n    t._t = setTimeout(function(){ t.classList.remove('show'); }, 3200);\n  }\n\n  /* ---------------- render ---------------- */\n  function sortMsgs(){\n    msgs.sort(function(a,b){ return a.ts - b.ts || (a.id < b.id ? -1 : 1); });\n  }\n\n  function render(){\n    var atBottom = (msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight) < 90;\n    var frag = document.createDocumentFragment();\n    var lastDay = '';\n    for (var i = 0; i < msgs.length; i++){\n      var m = msgs[i];\n      var k = dayKey(m.ts);\n      if (k !== lastDay){\n        var sep = document.createElement('div');\n        sep.className = 'day';\n        sep.textContent = dayLabel(m.ts);\n        frag.appendChild(sep);\n        lastDay = k;\n      }\n      frag.appendChild(bubble(m));\n    }\n    msgsEl.textContent = '';\n    msgsEl.appendChild(frag);\n    if (atBottom || !hasRenderedOnce){\n      msgsEl.scrollTop = msgsEl.scrollHeight;\n    }\n    hasRenderedOnce = true;\n    updateStatus();\n  }\n\n  function bubble(m){\n    var mine = m.sid === me.sid;\n    var row = document.createElement('div');\n    row.className = 'row ' + (mine ? 'me' : 'them');\n\n    var b = document.createElement('div');\n    b.className = 'msg ' + (mine ? 'me' : 'them');\n\n    if (!mine && m.name){\n      var who = document.createElement('div');\n      who.className = 'who';\n      who.dir = 'auto';\n      who.textContent = m.name;\n      b.appendChild(who);\n    }\n\n    var t = document.createElement('div');\n    t.className = 'text';\n    t.setAttribute('dir','auto');\n    t.textContent = m.text;\n    b.appendChild(t);\n\n    var meta = document.createElement('div');\n    meta.className = 'meta';\n    var time = document.createElement('span');\n    time.textContent = hhmm(m.ts);\n    meta.appendChild(time);\n\n    if (mine){\n      var ticks = document.createElement('span');\n      ticks.className = 'ticks' + (m.read ? ' read' : '');\n      ticks.textContent = (m.read || m.delivered) ? '✓✓' : '✓';\n      meta.appendChild(ticks);\n    }\n    b.appendChild(meta);\n    row.appendChild(b);\n    return row;\n  }\n\n  function updateStatus(){\n    if (peerTypingUntil > Date.now()){\n      statusLine.textContent = (peerName || 'الطرف التاني') + ' بيكتب…';\n      statusLine.className = 'status typing';\n      return;\n    }\n    statusLine.className = 'status';\n    if (!peerName){\n      statusLine.textContent = 'في انتظار الطرف التاني…';\n    } else if (peerOnline){\n      statusLine.textContent = peerName + ' معاك دلوقتي';\n    } else {\n      statusLine.textContent = peerName + ' مش متوصل';\n    }\n  }\n\n  function addMessages(list){\n    var byId = {};\n    for (var i = 0; i < msgs.length; i++) byId[msgs[i].id] = msgs[i];\n    var changed = false;\n    for (var j = 0; j < list.length; j++){\n      var m = list[j];\n      if (!validMsg(m)) continue;\n      var cur = byId[m.id];\n      if (!cur){\n        msgs.push(m);\n        byId[m.id] = m;\n        changed = true;\n      } else {\n        if (m.delivered && !cur.delivered){ cur.delivered = true; changed = true; }\n        if (m.read && !cur.read){ cur.read = true; changed = true; }\n      }\n    }\n    if (changed){ sortMsgs(); saveMsgs(); }\n    return changed;\n  }\n\n  function applyStatus(list){\n    var map = {};\n    for (var i = 0; i < msgs.length; i++) map[msgs[i].id] = msgs[i];\n    var changed = false;\n    for (var j = 0; j < list.length; j++){\n      var s = list[j];\n      var m = map[s.id];\n      if (!m) continue;\n      if (s.delivered && !m.delivered){ m.delivered = true; changed = true; }\n      if (s.read && !m.read){ m.read = true; changed = true; }\n    }\n    if (changed){ saveMsgs(); }\n    return changed;\n  }\n\n  /* ---------------- api ---------------- */\n  function post(path, body){\n    return fetch(path, {\n      method:'POST',\n      headers:{ 'Content-Type':'application/json' },\n      body: JSON.stringify(body || {})\n    }).then(function(res){\n      return res.json().catch(function(){ return {}; }).then(function(data){\n        return { ok: res.ok, status: res.status, data: data };\n      });\n    });\n  }\n\n  /* ---------------- socket ---------------- */\n  function wsUrl(){\n    var proto = location.protocol === 'https:' ? 'wss:' : 'ws:';\n    return proto + '//' + location.host + '/ws?token=' + encodeURIComponent(me.token);\n  }\n\n  function connect(){\n    if (!me.token) return;\n    try{\n      ws = new WebSocket(wsUrl());\n    }catch(e){\n      scheduleReconnect();\n      return;\n    }\n\n    ws.onopen = function(){\n      reconnectDelay = 800;\n      peerOnline = false;\n      // tell the server which messages we already hold so it can mark them delivered\n      var have = msgs.filter(function(m){ return m.sid !== me.sid; }).map(function(m){ return m.id; });\n      ws.send(JSON.stringify({ type:'hello', name: me.name, have: have.slice(-400) }));\n      updateStatus();\n      markVisibleRead();\n    };\n\n    ws.onmessage = function(ev){\n      var data;\n      try{ data = JSON.parse(ev.data); }catch(e){ return; }\n      handle(data);\n    };\n\n    ws.onclose = function(ev){\n      ws = null;\n      peerOnline = false;\n      updateStatus();\n      if (ev && ev.code === 4003){\n        showRefused('مش مسموح للجهاز ده يدخل الغرفة.');\n        return;\n      }\n      if (ev && ev.code === 4001){\n        // unknown token - the server may have lost its state; try to resume again\n        resume().then(function(ok){ if (!ok) showJoin(); });\n        return;\n      }\n      scheduleReconnect();\n    };\n\n    ws.onerror = function(){};\n  }\n\n  function scheduleReconnect(){\n    setTimeout(connect, reconnectDelay);\n    reconnectDelay = Math.min(reconnectDelay * 1.7, 8000);\n  }\n\n  function send(obj){\n    if (ws && ws.readyState === 1){\n      ws.send(JSON.stringify(obj));\n      return true;\n    }\n    return false;\n  }\n\n  function handle(d){\n    if (!d || typeof d.type !== 'string') return;\n    if (d.type === 'init'){\n      if (d.peerName) peerName = d.peerName;\n      peerOnline = !!d.peerOnline;\n      if (Array.isArray(d.messages) && addMessages(d.messages)) { /* changed */ }\n      render();\n      markVisibleRead();\n      return;\n    }\n    if (d.type === 'msg'){\n      if (d.message && validMsg(d.message)){\n        if (addMessages([d.message])) render();\n        if (d.message.sid !== me.sid){\n          markVisibleRead();\n          if (!document.hidden) send({ type:'read', ids:[d.message.id] });\n        }\n      }\n      return;\n    }\n    if (d.type === 'status'){\n      if (Array.isArray(d.status) && applyStatus(d.status)) render();\n      return;\n    }\n    if (d.type === 'presence'){\n      peerName = d.peerName || peerName;\n      peerOnline = !!d.peerOnline;\n      updateStatus();\n      return;\n    }\n    if (d.type === 'typing'){\n      if (d.from !== me.sid){\n        peerTypingUntil = d.on ? Date.now() + 4000 : 0;\n        if (d.name) peerName = d.name;\n        updateStatus();\n        if (d.on){\n          clearTimeout(window._typingTimer);\n          window._typingTimer = setTimeout(function(){\n            peerTypingUntil = 0;\n            updateStatus();\n          }, 4200);\n        }\n      }\n      return;\n    }\n    if (d.type === 'refused'){\n      showRefused(d.message || 'الغرفة فيها جهازين خلاص.');\n      return;\n    }\n  }\n\n  function markVisibleRead(){\n    if (document.hidden) return;\n    var ids = [];\n    for (var i = 0; i < msgs.length; i++){\n      if (msgs[i].sid !== me.sid && !msgs[i].read) ids.push(msgs[i].id);\n    }\n    if (ids.length) send({ type:'read', ids: ids.slice(-200) });\n  }\n\n  /* ---------------- screens ---------------- */\n  function showJoin(){\n    $('#join').classList.remove('hidden');\n    $('#chat').classList.add('hidden');\n    $('#refused').classList.add('hidden');\n  }\n  function showChat(){\n    $('#join').classList.add('hidden');\n    $('#refused').classList.add('hidden');\n    $('#chat').classList.remove('hidden');\n    render();\n    setTimeout(function(){ $('#msgInput').focus(); }, 120);\n  }\n  function showRefused(text){\n    $('#join').classList.add('hidden');\n    $('#chat').classList.add('hidden');\n    $('#refused').classList.remove('hidden');\n    if (text) $('#refusedText').textContent = text;\n    if (ws){ try{ ws.close(); }catch(e){} ws = null; }\n  }\n\n  /* ---------------- join / resume ---------------- */\n  function applySession(data){\n    me.token = data.token;\n    me.sid = data.sid;\n    me.name = data.name;\n    lsSet('kersan.token', me.token);\n    lsSet('kersan.name', me.name);\n    if (data.peerName) peerName = data.peerName;\n    peerOnline = !!data.peerOnline;\n    if (Array.isArray(data.messages)) addMessages(data.messages);\n    render();\n    connect();\n  }\n\n  function resume(){\n    if (!me.token) return Promise.resolve(false);\n    var history = loadMsgs();\n    var fresh = msgs.concat(history);\n    return post('/api/resume', {\n      token: me.token,\n      name: me.name,\n      history: fresh.slice(-600)\n    }).then(function(r){\n      if (r.ok && r.data && r.data.token){\n        msgs = [];\n        addMessages(history);\n        applySession(r.data);\n        showChat();\n        return true;\n      }\n      if (r.status === 403){\n        showRefused((r.data && r.data.error) || 'الغرفة فيها جهازين خلاص.');\n        return false;\n      }\n      return false;\n    }).catch(function(){ return false; });\n  }\n\n  $('#refusedReset').addEventListener('click', function(){\n    lsDel('kersan.token');\n    me.token = '';\n    me.sid = '';\n    showJoin();\n  });\n\n  $('#leaveBtn').addEventListener('click', function(){\n    if (!window.confirm('تخرج من الغرفة؟ الجهاز ده هيسيب مكانه لجهاز تاني.')) return;\n    post('/api/leave', { token: me.token }).catch(function(){});\n    lsDel('kersan.token');\n    me.token = '';\n    me.sid = '';\n    if (ws){ try{ ws.close(); }catch(e){} ws = null; }\n    msgs = [];\n    saveMsgs();\n    showJoin();\n    toast('خرجت من الغرفة. الرسائل اتمسحت من الجهاز.');\n  });\n\n  $('#joinForm').addEventListener('submit', function(ev){\n    ev.preventDefault();\n    var name = ($('#nameInput').value || '').trim();\n    var pw = $('#pwInput').value || '';\n    var err = $('#joinErr');\n    err.textContent = '';\n    if (!name){ err.textContent = 'اكتب اسمك الأول.'; return; }\n    if (!pw){ err.textContent = 'اكتب كلمة السر.'; return; }\n    var btn = $('#joinBtn');\n    btn.disabled = true;\n    btn.textContent = 'بيحاول يدخل…';\n    post('/api/join', { name: name, password: pw }).then(function(r){\n      btn.disabled = false;\n      btn.textContent = 'دخول';\n      if (r.ok && r.data && r.data.token){\n        msgs = loadMsgs();\n        applySession(r.data);\n        showChat();\n      } else {\n        err.textContent = (r.data && r.data.error) || 'مش عارف أدخّلك. جرب تاني.';\n      }\n    }).catch(function(){\n      btn.disabled = false;\n      btn.textContent = 'دخول';\n      err.textContent = 'مفيش اتصال بالسيرفر. جرب تاني.';\n    });\n  });\n\n  /* ---------------- composer ---------------- */\n  var input = $('#msgInput');\n\n  function autosize(){\n    input.style.height = 'auto';\n    input.style.height = Math.min(input.scrollHeight, 120) + 'px';\n  }\n  input.addEventListener('input', function(){\n    autosize();\n    if (!typingSent && input.value.trim()){\n      typingSent = true;\n      send({ type:'typing', on:true });\n    }\n    clearTimeout(typingResetTimer);\n    typingResetTimer = setTimeout(function(){\n      if (typingSent){ typingSent = false; send({ type:'typing', on:false }); }\n    }, 1800);\n  });\n\n  $('#composer').addEventListener('submit', function(ev){\n    ev.preventDefault();\n    var text = input.value.replace(/\\s+$/,'');\n    if (!text.trim()) return;\n    if (!send({ type:'msg', text: text, clientId: 'c' + Date.now() + Math.random().toString(36).slice(2,7) })){\n      toast('مفيش اتصال. استنى لحظة وجرب تاني.');\n      return;\n    }\n    input.value = '';\n    autosize();\n    typingSent = false;\n    send({ type:'typing', on:false });\n    hidePicker();\n  });\n\n  input.addEventListener('keydown', function(ev){\n    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing){\n      ev.preventDefault();\n      $('#composer').dispatchEvent(new Event('submit', { cancelable:true }));\n    }\n  });\n\n  /* ---------------- emoji picker ---------------- */\n  var EMOJI = [\n    { icon:'😀', name:'وجوه', list:['😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😗','😙','😚','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🥳','😏','😒','😞','😔','😟','😕','🙁','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤯','😳','🥵','🥶','😱','😨','😰','😥','😓','🤗','🤔','🤭','🤫','🤥','😶','😐','😑','😬','🙄','😯','😴','🤤','😪','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕'] },\n    { icon:'👍', name:'إيدين', list:['👍','👎','👌','🤌','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','👇','☝️','✋','🤚','🖐️','🖖','👋','🤝','🙏','💪','🦾','👏','🙌','👐','🤲','🤜','🤛','✊','👊','🫶'] },\n    { icon:'❤️', name:'قلوب', list:['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','♥️','💋','💌','🫀'] },\n    { icon:'🐶', name:'حيوانات', list:['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🐤','🦆','🦅','🦉','🦇','🐺','🐗','🐴','🦄','🐝','🐛','🦋','🐌','🐞','🐢','🐍','🦎','🐙','🦑','🦐','🦀','🐠','🐟','🐬','🐳','🐋','🦈','🐊','🐅','🐆','🦓','🦍','🐘','🦒','🐄','🐎','🐖','🐑','🐐','🦌','🐕','🐈','🐓','🦃','🦚','🦜'] },\n    { icon:'🍔', name:'أكل', list:['🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍈','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🥬','🥒','🌶️','🫑','🌽','🥕','🧄','🧅','🥔','🍠','🥐','🥯','🍞','🥖','🥨','🧀','🥚','🍳','🧈','🥞','🧇','🥓','🥩','🍗','🍖','🌭','🍔','🍟','🍕','🥪','🥙','🧆','🌮','🌯','🥗','🥘','🍝','🍜','🍲','🍛','🍣','🍱','🥟','🍤','🍙','🍚','🍘','🍥','🥮','🍢','🍡','🍧','🍨','🍦','🥧','🧁','🍰','🎂','🍮','🍭','🍬','🍫','🍿','🍩','🍪','🌰','🥜','🍯','🥛','🍼','☕','🍵','🧃','🥤','🧋','🍶','🍺','🍻','🥂','🍷','🥃','🍸','🍹','🧉'] },\n    { icon:'⚽', name:'رياضة', list:['⚽','🏀','🏈','⚾','🥎','🎾','🏐','🏉','🥏','🎱','🪀','🏓','🏸','🏒','🏑','🥍','🏏','🥅','⛳','🪁','🏹','🎣','🤿','🥊','🥋','🎽','🛹','🛼','🛷','⛸️','🥌','🎿','⛷️','🏂','🏋️','🤼','🤸','⛹️','🤺','🤾','🏌️','🏇','🧘','🏄','🏊','🤽','🚴','🚵','🎯','🎮','🕹️'] },\n    { icon:'✈️', name:'سفر', list:['🚗','🚕','🚙','🚌','🚎','🏎️','🚓','🚑','🚒','🚐','🛻','🚚','🚛','🚜','🛵','🏍️','🛺','🚲','🛴','🚨','🚔','🚍','🚝','🚄','🚅','🚈','🚂','🚆','🚇','🚊','🚉','✈️','🛫','🛬','🛩️','💺','🚀','🛸','🚁','🛶','⛵','🚤','🛥️','🛳️','⛴️','🚢','⚓','🗺️','🗿','🗽','🗼','🏰','🏯','🏟️','🎡','🎢','🎠','⛲','⛱️','🏖️','🏝️','🏜️','🌋','⛰️','🏔️','🗻','🏕️','⛺','🏠','🏡','🏢','🏬','🏭','🏗️','🌃','🌆','🌇','🌉'] },\n    { icon:'💡', name:'حاجات', list:['💡','🔦','🕯️','🪔','🧯','🛢️','💸','💵','💴','💶','💷','🪙','💰','💳','💎','⚖️','🪜','🧰','🪛','🔧','🔨','⚒️','🛠️','⛏️','🪚','🔩','⚙️','🪤','🧱','⛓️','🧲','🔫','💣','🧨','🪓','🔪','🗡️','⚔️','🛡️','🚬','⚰️','🪦','⚱️','🏺','🔮','📿','🧿','💈','⚗️','🔭','🔬','🕳️','🩹','🩺','💊','💉','🩸','🧬','🦠','🧫','🧪','🌡️','🧹','🧺','🧻','🚽','🚰','🚿','🛁','🛀','🧼','🪥','🪒','🧽','🪣','🧴','🛎️','🔑','🗝️','🚪','🪑','🛋️','🛏️','🖼️','🪞','🪟','🛍️','🛒','🎁','🎈','🎏','🎀','🪄','📦','📫','📮','📯','📜','📃','📄','📑','📊','📈','📉','🗒️','🗓️','📆','📅','📇','🗃️','🗳️','🗄️','📋','📁','📂','🗂️','🗞️','📰','📓','📔','📒','📕','📗','📘','📙','📚','📖','🔖','🧷','🔗','📎','🖇️','📐','📏','🧮','📌','📍','✂️','🖊️','🖋️','✒️','🖌️','🖍️','📝','✏️','🔍','🔎','🔏','🔐','🔒','🔓'] },\n    { icon:'✅', name:'رموز', list:['✅','❌','❎','✔️','☑️','🔘','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','🔺','🔻','🔸','🔹','🔶','🔷','🔳','🔲','▪️','▫️','◾','◽','◼️','◻️','🟥','🟧','🟨','🟩','🟦','🟪','⬛','⬜','🟫','🔈','🔇','🔉','🔊','🔔','🔕','📣','📢','💬','💭','🗯️','♠️','♣️','♥️','♦️','🃏','🎴','🀄','🕐','🕑','🕒','🕓','🕔','🕕','🕖','🕗','🕘','🕙','🕚','🕛','⏰','⏲️','⏱️','⌛','⏳','⭐','🌟','✨','⚡','🔥','💥','❄️','🌊','🎉','🎊','🎇','🎆','🌈','☀️','🌤️','⛅','🌧️','⛈️','🌩️','🌨️','🌪️','🌫️','🌙','🌚','🌝','🌞','⚠️','🚫','❗','❓','❕','❔','💯','🔞','📵','🚭','♻️','✳️','❇️','©️','®️','™️','🔟','🔠','🔡','🔤','🅰️','🆎','🅱️','🆑','🆒','🆓','🆔','🆕','🆖','🅾️','🆗','🅿️','🆘','🆙','🆚','🈁','🔚','🔙','🔛','🔝','🔜'] }\n  ];\n\n  var picker = $('#picker');\n  var pickerGrid = $('#pickerGrid');\n  var pickerTabs = $('#pickerTabs');\n  var currentCat = 0;\n\n  function buildPicker(){\n    EMOJI.forEach(function(cat, i){\n      var b = document.createElement('button');\n      b.type = 'button';\n      b.className = 'tab' + (i === 0 ? ' on' : '');\n      b.textContent = cat.icon;\n      b.title = cat.name;\n      b.addEventListener('click', function(){ setCat(i); });\n      pickerTabs.appendChild(b);\n    });\n    setCat(0);\n  }\n  function setCat(i){\n    currentCat = i;\n    var tabs = pickerTabs.children;\n    for (var t = 0; t < tabs.length; t++) tabs[t].classList.toggle('on', t === i);\n    pickerGrid.textContent = '';\n    var frag = document.createDocumentFragment();\n    EMOJI[i].list.forEach(function(ch){\n      var b = document.createElement('button');\n      b.type = 'button';\n      b.textContent = ch;\n      b.addEventListener('click', function(){ insertEmoji(ch); });\n      frag.appendChild(b);\n    });\n    pickerGrid.appendChild(frag);\n    pickerGrid.scrollTop = 0;\n  }\n  function insertEmoji(ch){\n    var start = input.selectionStart, end = input.selectionEnd;\n    var v = input.value;\n    if (typeof start === 'number'){\n      input.value = v.slice(0, start) + ch + v.slice(end);\n      var pos = start + ch.length;\n      input.setSelectionRange(pos, pos);\n    } else {\n      input.value = v + ch;\n    }\n    autosize();\n    input.focus();\n  }\n  function hidePicker(){ picker.classList.add('hidden'); }\n  $('#emojiBtn').addEventListener('click', function(ev){\n    ev.preventDefault();\n    picker.classList.toggle('hidden');\n    if (!picker.classList.contains('hidden')) pickerGrid.scrollTop = pickerGrid.scrollTop;\n  });\n  document.addEventListener('click', function(ev){\n    if (picker.classList.contains('hidden')) return;\n    if (picker.contains(ev.target) || ev.target === $('#emojiBtn')) return;\n    hidePicker();\n  });\n\n  /* ---------------- boot ---------------- */\n  document.addEventListener('visibilitychange', function(){\n    if (!document.hidden) markVisibleRead();\n  });\n\n  function boot(){\n    buildPicker();\n    me.token = lsGet('kersan.token');\n    me.name = lsGet('kersan.name');\n    msgs = loadMsgs();\n    if (me.token){\n      $('#nameInput').value = me.name || '';\n      resume().then(function(ok){\n        if (!ok) showJoin();\n      });\n    } else {\n      showJoin();\n    }\n    if ('serviceWorker' in navigator){\n      window.addEventListener('load', function(){\n        navigator.serviceWorker.register('/sw.js').catch(function(){});\n      });\n    }\n  }\n\n  boot();\n})();\n</script>\n</body>\n</html>\n";
const SW = "/* kersan service worker */\nconst CACHE = 'kersan-v1';\nconst SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/icon.svg'];\n\nself.addEventListener('install', (event) => {\n  self.skipWaiting();\n  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).catch(() => {}));\n});\n\nself.addEventListener('activate', (event) => {\n  event.waitUntil(\n    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))\n      .then(() => self.clients.claim())\n  );\n});\n\nself.addEventListener('fetch', (event) => {\n  const req = event.request;\n  if (req.method !== 'GET') return;\n  const url = new URL(req.url);\n  if (url.origin !== self.location.origin) return;\n  if (url.pathname.indexOf('/api/') === 0 || url.pathname === '/ws') return;\n  event.respondWith(\n    fetch(req).then((res) => {\n      const copy = res.clone();\n      caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});\n      return res;\n    }).catch(() => caches.match(req).then((hit) => hit || caches.match('/')))\n  );\n});\n";
const ICON_SVG = "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 512 512\" width=\"512\" height=\"512\">\n  <defs>\n    <linearGradient id=\"g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">\n      <stop offset=\"0\" stop-color=\"#075E54\"/>\n      <stop offset=\"1\" stop-color=\"#128C7E\"/>\n    </linearGradient>\n  </defs>\n  <rect width=\"512\" height=\"512\" fill=\"url(#g)\"/>\n  <path d=\"M157 126h198a51 51 0 0 1 51 51v102a51 51 0 0 1-51 51H243l-89 78v-78h-1a51 51 0 0 1-47-51V177a51 51 0 0 1 51-51z\" fill=\"#ffffff\"/>\n  <circle cx=\"182\" cy=\"228\" r=\"27\" fill=\"#075E54\"/>\n  <circle cx=\"256\" cy=\"228\" r=\"27\" fill=\"#075E54\"/>\n  <circle cx=\"330\" cy=\"228\" r=\"27\" fill=\"#075E54\"/>\n</svg>\n";
const ICON192 = Buffer.from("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", 'base64');
const ICON512 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAgAAAAIACAYAAAD0eNT6AAAvTUlEQVR42u3db69s91ne8XkGjY/PsV9D1RjeRAUhLyGllNqO89fx39iO7XNsmpA4IWkipZDYUg0ukEAbNQFspxWK1EQUJFT1AEmgeVRFxkH4YbHzDna19j777Nkza2bWWrN+a92/e30u6ffMMXjbmu8113Xv66x+5v73nfR+72/ev5ruPbD5frnX+9k+7wP73r8e/32wy/uVcd6H+r5/c9z78ND3qzvfP9v1PjLG+7fd30fHfPfufw+Wevdtv49N8e4/fe9q3kMTvoffP+17ZP09UPY9uut9oMx77PK7Y+t9cLz3eJ/3oePfx4e8Dw97Txz7PtLvPXn5rULD/0jwjwf/ucBfKfw/nBj+HwX/Y+H/rkXB/4GZ4P+BSeB/B/hXC//+BqAi+P9s9fD/lZngX9G3fvAH/2jwfyQx/Kf81v9YYvBPDf8nd79Vd/C/T+Qv8hf5Vw3+APB/CPzBH/zn/NbfzwCAP/iDf85v/Q8m7vvBX98v8j/SAMx67PfLeeCv79f3O/bT9zv2A/8g8L9y660c+y25748Hf32/vh/8azj2+yD4V9b3b8J/twFw7OfYT+Q/Dfz1/SJ/fb++f6LI/8peA6Dv1/eDv74f/MEf/NPD/7IBMO4D/uAv8tf3G/fR96c79ruy1wDo+x37OfYDf32/vt+4T8pjv90GQN+v7zfuA/7gL/IX+acY9+kK/1sGQOQv8hf5G/fR94M/+Gfu+7ffRycyAOAP/uBv3Af8jfuI/MPAfxoDYNxH36/vd+yn73fsB/6z9v2b8C9rAIz7gL++X98P/sZ9wD9E378J/3IGwLGfYz/jPvp+kb++X98fJPLfhn8ZA6Dv1/fr+437gD/4g3+ovr+8AQB/8Ad/fb9xH32/yD88/MczAMZ99P2O/fT9+n7jPuAf8tivnAHQ9+v7HfuBv8hf5C/yD3vs1/qeOtYAiPxF/iJ/x37gD/7gX0Xkvw7/4wwA+IM/+Bv3AX/jPiL/euD/1OW3Mu6j79f3i/yN+zj2A//cff8m/PsbAOM+4K/v1/eDv3Ef8K+u7z/OADj2c+xn3EffL/LX9+v7Q4/7dIV/dwOg79f36/uN+4A/+IN/lcd+ww0A+IM/+Ov7jfvo+0X+1R779TcAxn30/Y799P36fuM+4F/9sV8/A6Dv1/c79gN/kb/IX+Sf4tivuwEQ+Yv8Rf6O/cAf/ME/Vd9/2ACAP/iDv3Ef8DfuI/JP1/fvNwDGffT9+n7Hfvp+x37gn7LvbzcAxn3AX9+v7wd/4z7gn7rv72AAHPs59jPuo+8X+ev79f3Z4b9hAPT9+n59v3Ef8Ad/8M927HfAAIA/+IO/vt+4j75f5J/x2G+PATDu49hP36/v1/cb9wH/rMd+7e/B7gZA32/cB/zBX+Qv8jfukwP+nQ2AyF/kL/J37Af+4K/vr7fv34R/JwMA/uAP/sZ9wF/fL/Kvu+9fB38nA2DcR98v8nfsZ9wH/ME/R+Tf2QDo+437gL++37GfcR/jPjnhf+UTLQbAsZ9xH+M++n6Rv75f358b/lsGQN+v79f3G/cBf/AH/9qP/R48CP9LBgD8wR/89f3GffT9+v58x35t8L9tAIz7OPbT9+v79f3GfcA/aeTfAv9TA6DvN+4D/uAv8hf5G/fJ3fcPNwAif5G/cR99P/iDv74//LhPV/h3MwDgD/6O/Yz7gL++X99ffeTfzwAY99H3i/wd+xn3AX99fzr47zcA+n7jPuCv73fsZ9zHuE+Kvr+7AQB/kb9xH32/yF/fr+9PC/9tA6DvB399P/iDP/iDf7XjPsMMAPiDv3Effb9xH32/Y7+Uff9uA2Dcx7Gfvl/fr+837uPYbzHwPzMA+n7jPuAP/iJ/kb9xn9R9fw8DIPIX+Rv30feDP/jr+7PCf4cBAH/wd+xn3Af89f36/myR/wEDoO/X94v8HfsZ9wF/fX92+K8ZAOM+xn3AX9/v2M+4j3GfzJF/iwFw7CfyN+6j7xf56/uN+ywJ/mUMgL4f/I37gD/4g79jv3CR/+X3sZENAPiDv77fuI++X+Tv2C8w/D92+60c+zn2A399v77fuI9jv2XBfxwDoO837gP+In+Rv8jfsV/ovn8T/leePtYAiPxF/sZ9wB/8wV/fXx38jzMA4A/+xn3AH/xF/vr+aiL/c/APNwD6fn2/Yz99v2M/8Nf3Vw3//gbAuI9xH30/+Bv3AX99f5WR/3AD4NhP5G/cR+Qv8tf3G/dJAf/uBkDfD/7GfcAf/MHfsV/4cZ8u4O9uAMAf/PX9xn30/SJ/x35V9/39DIBjP8d++n59v3Ef8HfslxL+uw2Avt+4D/iL/EX+In/Hfmn6/m4GQOQv8jfuA/7gD/76/tTw3zYA4A/+xn3AH/xF/vr+lJF/uwHQ9+v7Hfvp+x37gb++fzHwPzMAxn2M++j7wd+4D/jr+9NH/gMMgGM/4z76fpG/vl/fb9wnE/w7GAB9v77fuA/4gz/4G/epZdxnJAMA/uCv7zfuo+8X+Tv2y9D39zAA+n7Hfvp+fb9xH/B37JcV/i0GQN/v2A/8Rf4if5G/Y79sff8BAyDyF/k79gN/8Ad/4z5LgP+aAQB/8DfuA/7GfUT++v7MkX+LAdD36/sd++n7HfuBv75/SfC/8vRDIxkA4z7gr+937Gfcx7iPvr8a+F95ZgwDIPI37qPvF/nr+/X94F8V/I8zAPp+fb9xH/AHf/A37hNq3Kcr/IcbAPAHf32/cR99v77fsV893/o34D/MADj20/fr+/X9xn3A37Ff1fDvbwCM+4A/+Iv8Rf7GffT91fX9ww2AyF/k79gP/MFf32/cJw38uxkA8Ad/4z7gr+8X+ev7KwF/N/gfNgD6fpG/Yz/jPuAP/vr+6vv+fgbAuA/46/sd+xn3Me6j708T+XczACJ/4z76fpG/vl/fD/5p4b9tAPT9+n7jPuAP/uBv3KfacZ9hBgD8wV/fb9xH36/vd+yXsu9ff3feeivHfvp+fb++37gP+Dv2Wxb8zwyAcR/wB3+Rv8jfuI++P3Xfvwn/ngZA5G/cR98P/uCv7zfukwH+PQwA+Dv2M+4D/vp+fb/Iv8ZjvzuHGwB9v8jfsZ9xH/DX94N/zX3/AANg3Af89f2O/Yz7GPfR92eI/DsaAJG/cR99v8hf36/vB/+s8N9hAMBf3w/+4A/+4G/cJ1Pf38EAgL9xH32/cR99v2M/fX+2vv+AAXDsp+/X9+v7jfs49gP/JcD/lgEw7gP+4C/yF/kb99H3Z+77t96zxxoAkb9xH30/+IO/vh/8q4P/nc8+fIQBAH/HfsZ9wF/kr+8X+dcD/2cv4D/MAOj7Rf6O/Yz7gL++H/yr6vvXwT/MABj3AX/HfsZ9wF/fL/KvMvIfbgBE/sZ99P0if32/cR/wTwH/7gYA/PX94A/+4O/Yz7hPtX3/MAMA/iJ/fb9xH5G/Yz99f2V9/3747zcAjv3AX99v3Af8HfuBf/XHfv0MgHEf8DfuI/IX+Tv20/en6fu7GQCRv3EffT/4g7++H/xTw3/bAIC/Yz/jPuAv8tf3i/xTHfvtNwD6fpG/Yz/jPuCv7wf/tH1/uwEw7gP+jv2M+4C/vl/knz7yH8kAGPfR94v8Rf76fuM+4F8r/AcaAH2/cZ/97188/8TJva+8dPtd/+NvnPzJ9292eH817fvBMt6rW++vx30/9Ha/v+n+/vbiXX/9myf3fu3l2+/dn3nWuI9xn6P6/hEMAPjr+y+/X/jSC7cBf/Pvf3xCROV08803Tg3Cjde/efKer3xB32/cZyoD4NhP33/27f4c+EQ0v84NwT2fuQ7+jv3GNgDGfZYO/3Po+4ZPFD8huPH6t9rNgL5/0X3/AAMg8l/ysV8T73/1e9/xqUpUoV788++evOcr/x78wX+IAQD/pY77NOD3bZ8oSSrwkzfOjIDIf7HHfj0NgL5/icd+wE/ECIB/zr6/owHQ9y+t7286fkd9RMtQczR4zwvXRf4LjPwvveuXDIBxnyX2/c1xHxEtTze+/S3wXzD81wyAvn9p4z7Nt35xP5FaYH8aYNwnS9+/Cf9bBgD8l9b3N+t8RETnuu/rv63vTzLu0xX+ew2Avj9n36/rJ6I2NbcB4J878r94j5y+lWO/ZcBf5E9E3SqBG/r+BcB/ywCI/HMe+zXwf+vtf/LpRkQH9dY7b2+bAPBPB/9LBgD8c477gD8RHWUCjPtUf+zXBv/bBkDkn/PYD/yJ6CgT8Nkb+v7avvV3hP+pAQD/vOM+4E9EMU2AyH9O8O82AMZ9qh/3AX8iimsCwD8C/LcNgL6/6nGf8wf+RDS2CTDuU3ffv98AgH/1f5iP3/MnolI63QnQ96eB/4UB0PdX3ffb9SeiKXTj238E/hVH/tsGAPxTwL/5o3yJiErrPV/9or4/AfxHMADGfebu+x39EdGU6n4UCP6R4X+kAdD3zzXus/m++r3v+FQiosn04l9817hPZX3/iAZA5D/3sZ/on4jiVQH6/lrgP9AAgP/cfb9f+SOiCFWAyL9O8A8wAMZ9IvT9rv6JKIoufisA/GuDfw8DoO+PBn+Hf0QUIQW457PP6fsrhH9HAwD+Ufp+h39EFE0v/sX3jPtUCP8OBkDfH6nvX39ERFHk2K8u8HcwAOAfFf66fyKKpBv/7Y/0/ZXB/84brQbAuE+0vt/lPxFF1ls/fRv8K4N/iwHQ90cZ99n17n3lJZ82RBRO9/3B7zj2iw7/G5ffSuQf+9hv8938+x/7pCGicLr5kzf0/RXBf80AgH/Uvn/zV/+IiKLq9FcCRf5hI/8WA2DcJ3Lf7/iPiGrROMeA4D8F/O+88WhHA6Dvnx3+4n8iyl8D6PvLg/8M/t0MgMh/tr7f7/4TUW0y7lMH/PcbAH3/rH2/638iqlH9fxvAuM8c8N9tAMA/FPxN/xJRLTqdBtb3h+v7297KuE/Mvl//T0Q1qvsdAPjPCf9tA+DYL0zfr/8nolrl2C9e37/bAIj8Q8P/F770gk8UIqpG73nxS8Z9gsP/zACAf7i+3wEgEdWs9kNAkf/ckX9hA6DvL/EcABJRTdo+BAT/aPAf0QAY9yn5/uT7N32iEFE1evXvvq/vDxj5FzAA+n4GgIho0wAY94kM/xEMgL5/ikdEVJuM+8SG/5EGAPwneQ+/3ycJEdVnAMA/VN8/kgEw7jMl/BkAIlqCAQD/aeE/wAAY95ka/gwAEWU3APr+aSL/IwyAY7+pwc8AEFFmA2DcZz749zAA+v654M8AEFFGAyDynz7yv/Se62QA9P1zwp8BIKJsBgD854f/AQNg3CcC/BkAIspkAPT980X+6/DfYwD0/RHAzwAQURYDYNwnFvx3GAB9fyT4MwBEVLsBEPnPDP/n2t8K/GPDnwEgopoNAPjH6Pv3GADjPlHhzwAQUa0GAPzjwv+WATDuExn+DAAR1Sh9f6y+v78BcOw3K/gZACJajAEw7jMp/O987rE9BkDfHwL+DAARpTcAIv8JwX8G/3YDoO8PBX8GgIhSGwDwn/Rb//pbGfeJDX8GgIhSGgB9/6zwv2wA9P3hwM8AEFFKAwD+s8P/wgDo+8PCnwEgolQGwLjPLH1/uwEA/9DwZwCIKI0B0PfP/q1/AgOg72cAiIgBAP+o8C9gAIz7MABERCf6/uDwvzquAXDsxwAQEa0ZAOM+4eB/de2t9P2x4c8AEFGVBkDkH+bYrw3+IxkAfX+x98jZIyKqzwCAf7TIf0QDYNxnCvgzAETEAIj8x4b/EQZA3z8V/N/1yAM+SYiIAQD/oyP/EQyAvn8a+D9w+xERMQDGfcaE/wADAP5TfetnAIiIAdD3jxn5X3rP9zIA+v454M8A7Ncf3/xfp+9XX/ryzvfMN752+tf84z/9v8X+nP73j//vwZ9T85q/pvlrl6rmv5HmZ9D8N3Po59Q8mtAAgP848H/+4q2M+8SGPwOw/QH9le/895N/+cLzJz9z//t6v3/+xIO3P8Czq/k5Nf+sQ35OzWv+t83fYwkmsvlnbf7bGPJzav5bbH5OSzaYxQ2Avn90+HcwAI79pu77GYDd32CHQn+fGWi+6WX64G5+Ts0/05g/p+Y1f89MyUDz77z5ZxoK/X1mYMkJShEDAP6jRf49DIC+PwL8l24ASoB/F+BqB9ox3/b7pAK1G6YSBokRKGAAjPsUhf8eA6DvnzPyZwCmA9pmIlBjNdDEz1P+nJpXYzXQ/Lsd+xv/EgzTLAZA318c/i0GwLhPNPgv0QA035ym/qDe/NCuxSRNkY7s+5ZbC9ymNpObxnKJaYDIP1bff8AA6Psjwn9pBqD5ljbXB/Xmh3ZkuM3xbbbG1KT5dxjh59S8pf3WAPjH6vv3GAB9f5S+f8kGYM5vaTWZgCgmKTrcIsG/tnRpcgNg3Gdy+N8yAOAf8Vv/0gxANPhHNQER4R/RBESE/9JMgL4/Vt+//R5vMQD6/lDwX4IBiAy1SCag6ZEj/5yaF6Hrjgz/JdUB4B+r79+E/7YBMO4TDv7ZDUB0+K8fvIFaHWZpzsNIJqCHAdD3zwr/CwPg2C9M378kA1AL1CJsBdQCtbnN0hS/47+UQ9OiBgD8Z4j8L8P/zADo+0PDP7MBiNr7R4u45/g9/xp3AmqoSJZ0DyDyjw3/iQyAyJ8ByPFhPce32+YbYo0/p+ZN/e22ppQk2t3EJAZA3z/bsd+utwL/2PDPagBq/bCe+tttTZH2nJVJjSlJlPuSSQyAyH/2vn9CA2DchwGo//BvX3fr23+sFKCmW5KlHASCf7zIfwIDoO9nAPJ++58ytq352/+UKUCtdVL2FMC4T2z4FzAAxn1Gf4/mMgAZPqynOt6q/VvtVGlJjcekS7gF0PfH6vsLGwB9fwn4ZzMAGb7Vnj81SYx4O8vPqfY/knq3AQD/CH1/IQNg3Kck/LMZgAzx/xRgy2SUSoItk1HKVgPo+2PDfwQDYNynJPizGYAMR21T1QAZ4v8paoAs8f9cvzpZ1gCAf6S+f2QD4NhvCvi/69EPuP5fINgy/ZxK1iWZjFK23wYw7hMb/ld/bbABEPlPBf9MBiBTrF0SbNmMUkmwZfs5ZboD0PfHOfZrg/9AAwD+U8I/kwHIFteWutxmAJb1GyVZp4FF/rH6/k349zQAxn2mAf9l+DMAywNbxqSkxDfbjEaJAdD3TwX/HgZA3z/1t/6MBiDTbwCUNAAZjVIJsGU0AJl+E8C4T6y+v+2twD9e5J/VAGT7sGYAGIDa9iWqMgD6/iLf+nsYAH3/3PBnABgABoABWJwB0PcXh/8eA2DcJwr83QAwAAyAG4DFGADHfpPBf4cBMO4z17EfA8AAnFT+R9tO+UcoMwDJDIBjv0nh32IAHPtF+dbPACx3uc2vAXZTtmXJRRsA4z5Fj/06GACRf0T4ZzIAGb/ZllDG328v9SfdSUoSGADHfpN+628xAOAfFf6mgJf5K1uM0jJ/tXRRU8D6/lnhf8sAGPeJ1PdnNgDZwFZytjUT2EoapWyjSZmk748N/6u/9vGTlb4/5rf+rAYgE9hKxdrZ6pKSsXamuiTfHwds3CdS378J/zMDIPIPDf9sBiAL2Er+SYDZwFbSKJ0k+hMBM/X/Ow2Avn/mb/0X8J/WAIA/A5DocnuKP7UtQ1oyxbfaLDVAid8oCWUA9P2zR/6bbwX+seGfzQBk+cCe4sM6Q1oyxbfaDKYy0x8DvGUAHPuFhH95A2DchwFIGG9P2dXWHG+XrkkypSWla5LZDIBjv7DwL2sAHPsxAHtU8yjQlB/WNacAU3baNZvKTOM/lwyAcZ8wx37TGgCR/zjvsbOXUbXGtnNEtTWmAFN++6+9WsrW/e83AI795v7WX9YAgP+o8M9qAGr8dttAbY4P6xq/3c4RaTf/bmozS9ku//cbAH1/JPiPawCM+xSBf2YDUFt3O+dKW03fbuc8aKtpbTLb7/3vNwD6/mjwH88A6PuLwP+OWy+zavnWFuFKu4a7iQh9dg1maa40aR4DoO+P0PeXMQAi/yLf+u9YiAGo4R4gypFWdLMUCWrRzVJ2+J8ZAH1/ZPhf/XfHGgDwLw7/JRiAyNFttAvtqCYg4jfaqCYg0x/4M6kB0PePBv7ztwL/2PC/47EPnixFzQdjJLhF/fWsaCYgcpwdyQQ0P6elwH90AwD+o8N/mAEw7jMp/JdkACLBLfoyW/NzigC35v+H6HF2hJuAJXT+xQyAY78i8O9vABz7FT322wT/Eg3A3HCr7VvanL9KWdOvsM2ZLtVgkkIaAMd+ReHfzwCI/Cf91r9kAzDXh3atH9TN79xP+euUzf+tGqdrpzaWS4v8RzUAjv3GAf8e+Hc3AOA/G/yXbADWv+WWNAK1Am3qn1Pz984wXFPaMGX5Oc1mAPT9Rb/1dzcAxn1mhz8DcBlwY35wN91wxj+EZWzAZTFIbT+nMe8Dmp8T8B9pAPT9k8F/vwHQ90/U9++HPwPQHuU2H7R949zmm1nzv1lKLNv8nJp/1uafuU8ysP5zWkp3PeTndF4bNf8tLrHjH9UA6Psnh/9uAyDyn/1bPwPQH3S7XsZvr8eAbt+ji3Rg388J8Ec0APr+WeDfbgDAPxT8GQAiSmsA9P2zgL/dAIB/OPgzAESU0gCA/6zwvzAAxn3Cwp8BIKJ0BsCx3+zwPzMAjv1mGfdhAIhocQbAsV8Y+E9rAET+DAARLdcAOPabZNyn+3tiIgMA/gwAES3XAOj7w3zrb8B//lbGfWLDnwEgoqoNgL4/JPzLGwDjPgwAES3TAOj7Q8O/nAEQ+Y/3HmcAiCijATDuMyf8yxgA8B8V/gwAEeUzAPr+OcFfxgCA/6jgZwCIKJ8BAP8I8B/XABj3KQJ/BoCI8hgAx35R4D+eATDuUwz+DAAR5TAAjv0iwf/qJ481ACL/4vBnAIiobgNg3Cci/I8zAOA/CfwZACKq1wDo+0OBfw3+ww2AcZ9JwM8AEFG9BkDfHxn+wwyAcZ9J4c8AEFFGA6Dvnz7yH24ARP4zwP9Dp4+IKJMBMO4zP/y7GwDwnw3+DAARZTIAIv/5Iv/+BgD8J4/81+HPABBRFgMA/nHgf9gAGPeZHf4MABHVbgAc+8WI/LsbAOM+IeDPABBRzQbAsV9M+LcbAJH/rH0/A0BEWQyAcZ+48N82AOAfDv4MABHVKJF/rL5/vwEw7hMm8mcAiCi1AQD/2eF/YQCM+4SFPwNARKkMgL5/tsh/2wCI/MNF/gwAEaU0AMZ9wsB/zQCAf1T4MwBEVL0BEPmHiPxbDAD4R4v8N99b77zt04SIqtFbP30H/IPD/+onnyxsABz7HQ3/5r36w7/2iUJE1ei1//MD8A8Y+a/Dv6wBMO4zCvwZACKqzgD86AeO/YLDv5wB0PePAv47Pn72rr/2X32iEFE1eu5PXzXuExz+ZQwA+I8K/+bd+/v/0ScKEVWj+7/xeyL/YH3/5rs2qgHQ9xeBf/Pe/etP+0Qhomr081/8JPgHhf+1tbcy7hMb/uePiKgW6ftjRv7XRjcAIv+i4D9/DgGJqAbtPwA07hMF/tc+dawBAP9J4N+8F//n//DJQkTh9dJf/pnIf9bI/wD8P3XxVuAfM/LffL/4m5/3yUJE4fXel78M/gH7/k34DzMAjv0mh787ACKqReAfN/I/zgAY95kN/u4AiCi6tvt/fX9U+PczAPr+2cB/x8c/fPru/f2XfcIQUVhd/P6/cZ/o8O9uAMB/dvifPyKi2PG/yH/OcZ8u4O9mAPT9oeDfPL8NQEQRdXb9D/4Rj/36GwDjPuHg3zy/DUBEEfXel/+Dvj945N/NAIj8w4F//d188w2fNkQURjf/4U3wrwz+7QYA/EPD3zEgEUXT2fGfyD/CuM9wA6DvDw//8/fWO2/71CGi2fXWT98B/wr6/t0GwLFfVfBv3vXXvumTh4hm13N/+ir4VxL5bxsA4z7Vwf/0PeEWgIjmVe/uX98fBv47DIC+PzT4b8G/eb/4W34jgIjmU6/Lf+M+oeDfYgDAvxb4nz/zwEQ0h1770Q9F/gHHfQYaAH1/9Mi/7b3708/4JCKiyfXzX/wU+Ff4rX/DABj3qRX+5+/66w4CiWg6dTr80/eHhn85AyDyLxb573qqACIKE/2Df3j4X/vUUwUMAPhPDv/zKsA2ABGVVPM7/wejf5H/rOM+XeE/vgHQ908S+e96fiuAiErq4NU/+If/1r/+VuCfA/7n796vmQkmovF1cO5X5F8V/MczAMZ9QsD/jic+cvpe/eHf+LQiotG0t/fX91cJ/2u/fqwB0PfP0vfvAv/6YwKIKC78jfvMDf/jDAD4h4U/E0BEqeBv3Gd0+A83APr+UJE/E0BE4O/Yby/4N+A/zAAY96kG/kwAEY0Kf31/1ZH/cAMg8g8S+feD/x1Pnr1X/5YJICLwB/++BgD8w/f9++B//kwGE9E+7Zz4FflXM+7TFf7dDIC+v7rIvw3+56/ZCbAYSETrahb+dv6eP/in6Pv7GwDwTwX/83fPZ549ufnmGz71iOjk5j+8uXveV+SfKvLvbgCM+9QH/ycPvytr74ZKgEjkr+9fJPzbDYC+P0Xffwj+508aQORbv3Gf5cF/2wCA/6Lgv/7ucxtAtOyuX9+fYtxnmAHQ96fs+7vA/+x99PTdeP1bjABRQvDvjPvBP/2x334DYNwnJfyv9IT/+mMEiIBf358r8t82ACL/asd9SsF//d339d8+ufkTNwJEtXX8B//4XvBfNPwvGQDwX07f3wX8t99TZ++eF66f3Pj2t5gBosDQb77t7zzuE/kvYtyntwEQ+S+z7+8C/rbXmIEmGWjmhdUERPPF+81sb/NNvzP0wX+xfX+rAQB/fX8f+O8zBC/++XdPTYGUgGj8b/ev/egHJy/95Z8NA75xH5H/fgNg3Gfpff8Q+Hd5TXVAY33re/vk/j98Zfv95+b9p3zvv+x7vzv++0bX93tF33tf/vLJ1ecfa3mPzwB+8M8I/zUDoO/P3ffPB/8rTz14ct/Xfwe5R9Crf/f9kzufeWj7Pdu8h6d51zffI2XfjV3v0fHfc13eY53e1S7v+T7v8Zngb9wnK/xvGQDwd+xXBvznjwEoBP9nE8P/RmL4P58Y/sZ9qoH/uAZA5J/u2G8M+DMAx6uJ+ME/Pvyvgr9jv6DHftvvE6dvBf6O/UrCnwEoBf+lRf6PzAT+SuGv7xf5H4D/OAZA5O/Ybw/8GYDhx34/97nnwV/fD/7gXwT+1z59rAEAf33/Afhf+cSDJ/f9AQMA/guFv8jfuE80+H/64q1E/vr+IuC/BX8GwLGfYz/w1/fP2fe3w3+YAQB/fX8P+DMAY8D/YfB37GfcR+R/dOR/nAEAf31/h8h/8zEAjv3iR/6O/cB/WfDvZwD0/cZ9BsCfAQB/x37GfcA/RuQ/zACAv2O/HpE/A3DEsZ++X9+v7zfuMwH8DxsAkb9jvyPhzwCAv74f/B37xYj8uxsA8HfsNwL8GYCAx37GffT9Iv/F9f3dDYDI37HfwL6fAQB/fb9xH/CPD/92AwD++v4R4c8AOPbT94v8jfvM3/fvNwAif33/SJE/A9AB/vp+8Ad/ff+M8L8wAOCv7y8E/6UbgN3HfsZ9HPsZ9xH5Txv5bxsA8Nf3jxz5MwBB4G/cx7Ef+IP/8QZA3w/+DIBjP8d+xn3Av+bIf4ABAH/jPgzAUfDX9+v79f3GfYLBv4MBEPk79mMAHPvp+8HfsV8t4z4jGQDwd+zHABwPf+M++n59v8g/Hvx3GADjPvp+BsCxn77fuA/4Z4Z/iwHQ9xv3YQDA37iPyN+4T7a+/4ABEPnr+0u8j6U1AI79wB/89f21wn/NAIC/vr8M/LMagHb4G/dx7GfcR+QfN/JvMQDgr+8vB/+MBsCxn3EffT/41w7/a595+kgDoO8H/wPwz2YAwN+xn3Ef8K818l+H/3EGAPwXPe7TCf5Pn70MBmDr2E/fr+/X9xv3qRj+ww2AYz99/4Fv/efwz2AAwF/fD/6O/aqP/DfgP8wAOPYD/x7wr90AzHrsZ9xH3y/y1/cXAH9/A2DcR98/AP41GwDw1/eDP/hnhX93A6DvN+4zEP61GgDHfvp+kb9xn0x9/zADoO8X+Q8Ef60G4BL89f3gD/76/oTwP2wA9P3gfyT8azIA7cd+xn0c+xn3EfnniPy7GwDjPvr+EeBfiwGYFf7GfRz7gT/4Twz/dgOg7wf/EeFfgwFw7OfYz7gP+C8h8t9vAMDfuE/HcZ8sBuAS/PX9+n59v3GfhcD/sgFw7KfvH/Fbfw0GwLGfvh/8HftlG/fpbwAc+4F/IfhHNQDb8Dfuo+/X94v88/b97QbAuI++vyD8oxkAx376fvAHf/AfZAD0/eBfrwEAf32/yN+4z1L7/iMNgL5f5F+vAXDsB/7gr+8H/0EGQN8P/vUagG34G/dx7GfcR+S/vMh/gAHQ94v86zUAjv2M++j7wR/8exsA4z7gX7cBAH/HfsZ9wF/k39sAOPYz7lOvAbh07Kfv1/fr+437gH9XA+DYT99frwEAf30/+Dv2W/K4zxEGwLEf+JcwAK/kPvYz7qPvF/nr+ysC/4YBMO6j7y/1Hjq57w9fAX99v3Ef8Af/QPC/9sKpAdD3g385+F95prwBcOyn7xf5G/fR93cHf/PuGmwA9P0i/47wL20AbsNf3w/+4K/vB/+D8L/r9ntmgAHQ94P/IfCvwb+UAdg+9jPu49jPuI/IX+TfFf79DYC+X+Tf8Vt/SQMwG/yN+zj2A3/wrxr+z1x6K+M+4F8S/mMbAMd+jv2M+4C/yL9/378J/+4GwLGfcZ+B8B/TANyGv75f36/vN+4D/r0j/34GwLGfvr9n31/KADj20/eDv2M/4z7jwX+/AXDsB/4jwH8MA3AZ/sZ99P36fpG/vr9v39/dADj20/cfEfmPZQAc++n7wR/8wb8M/NsNgL4f/EeE/1ADAP76fpG/cR99/zjHfocNgL5f5F8A/kMMgGM/8Ad/fT/4j9v37zYA+n7wH6nv33wNyO/vYQAuw9+4j2M/4z4if5F/CfifGQB9v8i/wLf+c/j3MQDLPvYz7qPvB3/wL9f3j2wAjPuA/2H4dzUA4O/Yz7gP+Iv8y/X9IxoA4z5LH/fpCv9DBuD2sZ++X9+v7zfuA/5FI/8RDIBjP31/N/AfMgDgr+8Hf8d+xn3mgf8AA+DYD/z7wX+XAZjl2M+4j75f5K/vX2jff6QB0Pfr+/vDv80ALBv++n7wB3/wnx/+HQ2AcR/wHw7/TQPg2E/fL/I37qPvn/bYb6AB0Pcb9zkO/usG4BT++n7wB399P/hP3vf3NAD6fn3/ceA/f7/00pfWjv2M+zj2M+4j8hf5zw3/PQZA3y/yHwf+t5/I37Gfvh/8wX+2vn/rfXbLABj3AX/w1/cb9wF/fX+2vn8T/hsGwLiPcZ+R4a/v1/fr+437gH+YyH8d/msGwLGfvr/Et37w1/eDv2M/4z4R4X/LADj2A3+Rv3Effb/IX9+fue9veyt9v74f/PX9xn3AH/yXBP9nT9/KuA/4g79xH5G/cR99f95jvzb4dzMA+n7jPvp+8Ad/fT/4V933b8L/sAHQ9+v7I33rB3/HfiJ/kb9xn0F9/yb8dxsAfb/IX+Rv3MexH/iDf5q+v5sBAH/wB3/HfsZ9wF/kn6rvP2wAjPsY99H36/tF/sZ9wD9d37/fADj20/eDv74f/B37GfdZBPwvDIBjP/AX+Rv30feL/PX91Y/7dIX/mQHQ9+v7wV/fb9wH/ME/7bHfIANg3Af8wV/fL/I37qPvr/vYr7cBEPkb99H3gz/46/vBP0ff38kA6Pv1/cZ9HPsZ9xH5i/zrHPcZbAD0/SJ/kb9jP30/+IN/vr5/rwEAf/AHf8d+xn3AX+Sfs+/faQCM+xj30ffr+/X9xn3AP2/f32oA9P36fvDX94O/Yz/jPsuCf0cDAP6O/Yz76Pv1/SJ/fX+tx34DDYC+X9+v79f3gz/4g3+Wb/233+d2GgDjPuAP/vp+kb9xH8d+6eD/uYu3Evkb99H3gz/46/vBP3ffvwn/FgMA/vp+8HfsJ/IX+Rv3ydb3b8J/wwCI/EX+In/HfuAP/vr+jH3/HgMA/uAP/o79jPuAv74/c+TfYgCM++j7Rf76fn2/cR99/5Lgf9fnrh8wAPp+4z7gr+8Hf+M+4J8O/vsNAPg79jPuo+/X9+v79f3VH/u1wX+3AdD36/v1/fp+8Ad/8E9x7LcJ/t0GAPzBH/z1/cZ99P2O/dJF/rsNgMjfsZ++H/z1/cZ99P2LgP+FAQB/fT/4O/YT+Yv8jfuk7fvbDYDIX+Qv8nfsB/7gr+9P1Pcfhn8hAwD+4K/vN+4D/vp+fX9U8BcwAMZ99P36fpG/cR/w1/fXAP8RDYC+37iPvh/8HfsZ9wH/WuA/kgEAf5G/cR99v8hf32/cpyb4j2AA9P3gr+837gP+4O/YL8q4z0QGAPzBH/xF/sZ99P2O/Wr61n+kATDu49jPsR/46/uN++j7a4b/AAOg7zfu49gP/EX+In/jPrXDv6cBEPmL/I37OPYDf/DX92eA/12/0dkAgD/46/uN+4C/vl/fXz34b8G/gwEw7qPv1/eL/I37gL++Pxv8DxgAfb9xH30/+Dv2M+4D/lki/823An/jPsZ99P0if32/vn9Z8N9hAPT94K/vN+4D/uDv2K/GcZ+u8G8xAOAP/uAv8jfuo+937Jet799jAIz7OPZz7Af++n7jPvr+pcD/lgHQ9xv3cewH/iJ/kb9xn8x9f3cDIPIX+Rv3cewH/uCv708L/7t+40aLAQB/8HfsZ9wH/PX9+v50kf85+M/fyriPvl/fL/I37gP++v5lwf+yAdD3G/fR94O/Yz/jPuCfNvJvNwDgL/I37qPvF/nr+437LAb+ZwZA3w/++n7jPuAP/o79Uoz7dAH/BAYA/MFf3y/yN+6j73fsFxH+hQyAcR99P/iDv74f/PX9keFfwADo+8HfsZ9xH5G/yN+4T7S+v7ABEPmL/B376fvBH/yN+9QA/xENAPiDv2M/4z7gL/LX90eO/AsYAH2/yF/fr+837gP++v6a4H+kATDuA/76fvB37GfcB/xrifxHMgCO/Yz76Pv1/SJ/fb9xn1rhP9AA6Pv1/fp+8Ad/8DfuU1vkf+l9vrcBAH/w1/eL/I376Psd+1UL/89fvJVxH30/+IO/vh/89f3Lgn9HA6DvB3/HfsZ9RP4if+M+Nff9m/DvYABE/iJ/x376fvAHf+M+2eB/wACAP/g79jPuA/4if31/lsh//d292wDo+0X++n59v3Ef8Nf3Z4P/3WtvZdwH/PX94O/Yz7gP+OeP/O/ebQAc+xn30ffr+0X++n7jPkuA/5oB0Pfr+/X94A/+4G/cp/Zxn67wv2UAwB/89f0if+M++n7HflmP/drfc2sGwLGfvh/8wV/f79gP/NMd+7XB/8IA6PvB37GfyF/kL/I37pO279+E/5kBEPmL/B37gT/4g79xn0XBf0IDAP76fuM+4K/v1/eL/Ofq+9veSt8v8tf36/uN++j7wT933z+xATDuA/76fsd+xn3AX98fEf4FDYBxH+M++n6Rv75f3w/+UeFfyADo+/X9xn3AH/zB37hPZPgXMADgD/4if+M++n7Hfvr+SMd+ExgAx36O/cBf32/cR98P/pG/9Y9sAIz7gL9jP5G/yN+4j76/JviPYABE/sZ9HPuBP/jr+4371Ab/u79wlAEAf32/cR/w1/fr+0X+NfT9m/A/wgDo+/X9In/jPuCv7wf/qr71r8F/gAEw7gP++n7HfsZ9wF/fX2Pkv/lWjv2M++j7Rf76fn2/Y79lwb+HAdD36/uN+4A/+IO/cZ8s8O9oAMAf/EX+xn30/Y799P21HvsNNACO/Rz7gb++37iPvh/8az7262kAjPuAv2M/kb/I37iPvj9T5N/BAIj8jfs49gN/8Nf3G/fJDP8WAwD++n7jPuCv79f3i/yz9f0HDIC+X98v8jfuA/76fvDP2PfvMADGfcBf3+/Yz7gP+Ov7s0f+7QZA5G/cR98v8tf36/vBfzHwv/sLz5+swF/fb9wH/MEf/I37LAv+gwwA+Bv3Efkb99H3O/bT99dz7LcJ/kEGQN/v2A/89f3gr+8H/7qO/drg39kAGPdx7Af+In+Rv3EffX/dkX9vAyDyN+7j2A/8wV/fD/654H/QAIC/Yz/jPuAv8tf3i/xr7Pv3w795/x/Pl6PbIIJisAAAAABJRU5ErkJggg==", 'base64');

const MANIFEST = {
  name: 'kersan',
  short_name: 'kersan',
  description: 'kersan - غرفة خاصة لجهازين',
  lang: 'ar',
  dir: 'rtl',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  orientation: 'portrait',
  background_color: '#ECE5DD',
  theme_color: '#075E54',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
  ]
};
const MANIFEST_JSON = JSON.stringify(MANIFEST, null, 2);

/* ------------------------------------------------------------------ */
/* config                                                              */
/* ------------------------------------------------------------------ */

const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';
const ROOM_PASSWORD = process.env.KERSAN_PASSWORD || 'soso';
const MAX_PARTICIPANTS = 2;
const MAX_MESSAGES = 800;
const MAX_BODY = 3 * 1024 * 1024;
const DATA_DIR = process.env.KERSAN_DATA_DIR || path.join(__dirname, 'data');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

/* ------------------------------------------------------------------ */
/* state                                                               */
/* ------------------------------------------------------------------ */

let state = { slots: {}, messages: [] };

function sidFor(token) {
  return crypto.createHash('sha256').update(token).digest('hex').slice(0, 12);
}

function loadState() {
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.slots && Array.isArray(parsed.messages)) {
      state.slots = parsed.slots;
      state.messages = parsed.messages.filter(isMessage);
      for (const token of Object.keys(state.slots)) {
        state.slots[token].conns = new Set();
        state.slots[token].lastSeen = state.slots[token].lastSeen || Date.now();
      }
    }
  } catch (err) {
    /* no state yet - first boot */
  }
}

let saveTimer = null;
function saveState() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const plain = {
        slots: {},
        messages: state.messages.slice(-MAX_MESSAGES)
      };
      for (const token of Object.keys(state.slots)) {
        const s = state.slots[token];
        plain.slots[token] = { token: s.token, sid: s.sid, name: s.name, joinedAt: s.joinedAt, lastSeen: s.lastSeen };
      }
      fs.writeFileSync(STATE_FILE, JSON.stringify(plain));
    } catch (err) {
      /* ephemeral filesystem - not fatal */
    }
  }, 400);
}

function slotCount() {
  return Object.keys(state.slots).length;
}

function slotConns(slot) {
  if (!slot) return new Set();
  if (!(slot.conns instanceof Set)) slot.conns = new Set();
  return slot.conns;
}

function online(slot) {
  return slotConns(slot).size > 0;
}

function sendToSlot(slot, obj) {
  let sent = 0;
  for (const conn of slotConns(slot)) {
    if (sendTo(conn, obj)) sent++;
  }
  return sent;
}

function otherSlot(token) {
  for (const key of Object.keys(state.slots)) {
    if (key !== token) return state.slots[key];
  }
  return null;
}

function isMessage(m) {
  return m && typeof m === 'object' &&
    typeof m.id === 'string' && m.id.length > 0 && m.id.length < 80 &&
    typeof m.sid === 'string' &&
    typeof m.text === 'string' && m.text.length > 0 && m.text.length <= 4000 &&
    typeof m.ts === 'number' && isFinite(m.ts) && m.ts > 0;
}

function cleanMessage(m) {
  return {
    id: m.id,
    sid: m.sid,
    name: typeof m.name === 'string' ? m.name.slice(0, 40) : '',
    text: m.text.slice(0, 4000),
    ts: m.ts,
    delivered: !!m.delivered,
    read: !!m.read
  };
}

function mergeMessages(list) {
  const byId = new Map();
  for (const m of state.messages) byId.set(m.id, m);
  let added = 0;
  for (const raw of list) {
    if (!isMessage(raw)) continue;
    const cur = byId.get(raw.id);
    if (!cur) {
      const msg = cleanMessage(raw);
      state.messages.push(msg);
      byId.set(msg.id, msg);
      added++;
    } else {
      if (raw.delivered) cur.delivered = true;
      if (raw.read) cur.read = true;
    }
  }
  if (added) {
    state.messages.sort((a, b) => a.ts - b.ts);
    if (state.messages.length > MAX_MESSAGES) {
      state.messages = state.messages.slice(-MAX_MESSAGES);
    }
  }
  return added;
}

/* ------------------------------------------------------------------ */
/* http helpers                                                        */
/* ------------------------------------------------------------------ */

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      if (!text) return resolve({});
      try {
        resolve(JSON.parse(text));
      } catch (err) {
        reject(new Error('bad json'));
      }
    });
    req.on('error', reject);
  });
}

function sendFile(res, status, type, body, extraHeaders) {
  const headers = Object.assign({
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'public, max-age=300'
  }, extraHeaders || {});
  res.writeHead(status, headers);
  res.end(body);
}

/* ------------------------------------------------------------------ */
/* routes                                                              */
/* ------------------------------------------------------------------ */

function handleJoin(req, res) {
  readBody(req).then((body) => {
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 24) : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!name) return sendJson(res, 400, { error: 'اكتب اسمك الأول.' });
    if (password !== ROOM_PASSWORD) {
      return sendJson(res, 401, { error: 'كلمة السر غلط. جرب تاني.' });
    }
    if (slotCount() >= MAX_PARTICIPANTS) {
      return sendJson(res, 403, {
        error: 'الغرفة فيها جهازين خلاص. اقفل التطبيق على واحد منهم وجرب تاني.'
      });
    }
    const token = crypto.randomBytes(24).toString('hex');
    const slot = {
      token,
      sid: sidFor(token),
      name,
      joinedAt: Date.now(),
      lastSeen: Date.now(),
      conns: new Set()
    };
    state.slots[token] = slot;
    saveState();
    const peer = otherSlot(token);
    sendJson(res, 200, {
      token,
      sid: slot.sid,
      name: slot.name,
      peerName: peer ? peer.name : '',
      peerOnline: online(peer),
      messages: state.messages
    });
  }).catch(() => sendJson(res, 400, { error: 'طلب غير صالح.' }));
}

function handleResume(req, res) {
  readBody(req).then((body) => {
    const token = typeof body.token === 'string' ? body.token : '';
    const name = typeof body.name === 'string' ? body.name.trim().slice(0, 24) : '';
    if (!token || token.length < 20 || token.length > 128) {
      return sendJson(res, 410, { error: 'الجلسة مش معروفة. ادخل من الأول.' });
    }
    const history = Array.isArray(body.history) ? body.history.slice(-600) : [];
    mergeMessages(history);

    let slot = state.slots[token];
    if (!slot) {
      if (slotCount() >= MAX_PARTICIPANTS) {
        return sendJson(res, 403, {
          error: 'الغرفة فيها جهازين خلاص. اقفل التطبيق على واحد منهم وجرب تاني.'
        });
      }
      slot = {
        token,
        sid: sidFor(token),
        name: name || 'جهاز',
        joinedAt: Date.now(),
        lastSeen: Date.now(),
        conns: new Set()
      };
      state.slots[token] = slot;
    } else {
      slot.lastSeen = Date.now();
      if (name) slot.name = name;
    }
    saveState();
    const peer = otherSlot(token);
    sendJson(res, 200, {
      token,
      sid: slot.sid,
      name: slot.name,
      peerName: peer ? peer.name : '',
      peerOnline: online(peer),
      messages: state.messages
    });
  }).catch(() => sendJson(res, 400, { error: 'طلب غير صالح.' }));
}

function handleLeave(req, res) {
  readBody(req).then((body) => {
    const token = typeof body.token === 'string' ? body.token : '';
    const slot = state.slots[token];
    if (slot) {
      for (const conn of slotConns(slot)) {
        try { conn.close(4002, 'left'); } catch (err) {}
      }
      delete state.slots[token];
      saveState();
      broadcastPresence();
    }
    sendJson(res, 200, { left: true });
  }).catch(() => sendJson(res, 200, { left: false }));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;

  if (req.method === 'POST' && pathname === '/api/join') return handleJoin(req, res);
  if (req.method === 'POST' && pathname === '/api/resume') return handleResume(req, res);
  if (req.method === 'POST' && pathname === '/api/leave') return handleLeave(req, res);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendJson(res, 405, { error: 'method not allowed' });
  }

  if (pathname === '/healthz' || pathname === '/health') {
    return sendFile(res, 200, 'text/plain; charset=utf-8', 'ok', { 'Cache-Control': 'no-store' });
  }
  if (pathname === '/' || pathname === '/index.html') {
    return sendFile(res, 200, 'text/html; charset=utf-8', PAGE, { 'Cache-Control': 'no-cache' });
  }
  if (pathname === '/sw.js') {
    return sendFile(res, 200, 'application/javascript; charset=utf-8', SW, { 'Cache-Control': 'no-cache' });
  }
  if (pathname === '/manifest.webmanifest' || pathname === '/manifest.json') {
    return sendFile(res, 200, 'application/manifest+json; charset=utf-8', MANIFEST_JSON);
  }
  if (pathname === '/icon-192.png' || pathname === '/apple-touch-icon.png') {
    return sendFile(res, 200, 'image/png', ICON192, { 'Cache-Control': 'public, max-age=86400' });
  }
  if (pathname === '/icon-512.png') {
    return sendFile(res, 200, 'image/png', ICON512, { 'Cache-Control': 'public, max-age=86400' });
  }
  if (pathname === '/icon.svg') {
    return sendFile(res, 200, 'image/svg+xml; charset=utf-8', ICON_SVG, { 'Cache-Control': 'public, max-age=86400' });
  }
  if (pathname === '/favicon.ico') {
    return sendFile(res, 200, 'image/png', ICON192, { 'Cache-Control': 'public, max-age=86400' });
  }
  return sendJson(res, 404, { error: 'not found' });
});

/* ------------------------------------------------------------------ */
/* websocket                                                           */
/* ------------------------------------------------------------------ */

const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 });

function sendTo(conn, obj) {
  if (!conn) return false;
  if (conn.readyState !== 1) return false;
  try {
    conn.send(JSON.stringify(obj));
    return true;
  } catch (err) {
    return false;
  }
}

function broadcastPresence() {
  for (const token of Object.keys(state.slots)) {
    const slot = state.slots[token];
    if (!online(slot)) continue;
    const peer = otherSlot(token);
    sendToSlot(slot, {
      type: 'presence',
      peerName: peer ? peer.name : '',
      peerOnline: online(peer)
    });
  }
}

wss.on('connection', (conn, req) => {
  let token = '';
  try {
    token = new URL(req.url, 'http://localhost').searchParams.get('token') || '';
  } catch (err) {
    token = '';
  }
  const slot = token ? state.slots[token] : null;
  if (!slot) {
    sendTo(conn, { type: 'refused', message: 'الجلسة مش معروفة. ادخل من الأول.' });
    conn.close(4001, 'unknown token');
    return;
  }

  slotConns(slot).add(conn);
  slot.lastSeen = Date.now();
  conn.isAlive = true;
  conn.token = token;

  const peer = otherSlot(token);
  sendTo(conn, {
    type: 'init',
    sid: slot.sid,
    name: slot.name,
    peerName: peer ? peer.name : '',
    peerOnline: online(peer),
    messages: state.messages
  });
  broadcastPresence();

  conn.on('pong', () => { conn.isAlive = true; });

  conn.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString('utf8'));
    } catch (err) {
      return;
    }
    if (!data || typeof data.type !== 'string') return;
    const current = state.slots[token];
    if (!current) return;
    current.lastSeen = Date.now();

    if (data.type === 'hello') {
      if (typeof data.name === 'string' && data.name.trim()) {
        current.name = data.name.trim().slice(0, 24);
      }
      if (Array.isArray(data.have)) {
        const ids = new Set(data.have.filter((x) => typeof x === 'string'));
        const status = [];
        for (const m of state.messages) {
          if (m.sid !== current.sid && ids.has(m.id) && !m.delivered) {
            m.delivered = true;
            status.push({ id: m.id, delivered: true, read: m.read });
          }
        }
        if (status.length) {
          saveState();
          sendToSlot(otherSlot(token), { type: 'status', status });
        }
      }
      broadcastPresence();
      return;
    }

    if (data.type === 'msg') {
      const text = typeof data.text === 'string' ? data.text : '';
      if (!text.trim()) return;
      const peerSlot = otherSlot(token);
      const peerReachable = online(peerSlot);
      const msg = {
        id: 'm' + Date.now().toString(36) + crypto.randomBytes(4).toString('hex'),
        sid: current.sid,
        name: current.name,
        text: text.slice(0, 4000),
        ts: Date.now(),
        delivered: peerReachable,
        read: false
      };
      state.messages.push(msg);
      if (state.messages.length > MAX_MESSAGES) state.messages = state.messages.slice(-MAX_MESSAGES);
      saveState();
      sendToSlot(slot, { type: 'msg', message: msg });
      sendToSlot(peerSlot, { type: 'msg', message: msg });
      return;
    }

    if (data.type === 'read' || data.type === 'delivered') {
      const ids = Array.isArray(data.ids) ? data.ids.filter((x) => typeof x === 'string').slice(0, 300) : [];
      if (!ids.length) return;
      const wanted = new Set(ids);
      const status = [];
      for (const m of state.messages) {
        if (m.sid === current.sid) continue;
        if (!wanted.has(m.id)) continue;
        let changed = false;
        if (data.type === 'delivered' && !m.delivered) { m.delivered = true; changed = true; }
        if (data.type === 'read') {
          if (!m.delivered) { m.delivered = true; changed = true; }
          if (!m.read) { m.read = true; changed = true; }
        }
        if (changed) status.push({ id: m.id, delivered: m.delivered, read: m.read });
      }
      if (status.length) {
        saveState();
        for (const key of Object.keys(state.slots)) {
          const s = state.slots[key];
          if (s.sid !== current.sid) sendToSlot(s, { type: 'status', status });
        }
      }
      return;
    }

    if (data.type === 'typing') {
      sendToSlot(otherSlot(token), {
        type: 'typing',
        from: current.sid,
        name: current.name,
        on: !!data.on
      });
      return;
    }
  });

  conn.on('close', () => {
    const current = state.slots[token];
    if (!current) return;
    slotConns(current).delete(conn);
    current.lastSeen = Date.now();
    saveState();
    broadcastPresence();
  });

  conn.on('error', () => {});
});

const heartbeat = setInterval(() => {
  wss.clients.forEach((conn) => {
    if (conn.isAlive === false) {
      try { conn.terminate(); } catch (err) {}
      return;
    }
    conn.isAlive = false;
    try { conn.ping(); } catch (err) {}
  });
}, 30000);
heartbeat.unref();

/* ------------------------------------------------------------------ */
/* boot                                                                */
/* ------------------------------------------------------------------ */

loadState();

server.listen(PORT, HOST, () => {
  console.log('kersan listening on http://' + HOST + ':' + PORT);
  console.log('embedded page: ' + Buffer.byteLength(PAGE) + ' bytes, ' +
    (PAGE.indexOf('</html>') > -1 ? 'complete.' : 'INCOMPLETE - the page is truncated.'));
  console.log('icon-192: ' + ICON192.length + ' bytes, icon-512: ' + ICON512.length + ' bytes');
});

process.on('SIGTERM', () => {
  try { saveState(); } catch (err) {}
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
});

module.exports = { server, wss, state };
