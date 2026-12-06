// Autopilot UI extras: favicon, Enter-to-submit, live queue refresh, retry failed posts.
// Load AFTER the main script:  <script src="extras.js"></script>
(function(){
  var l=document.createElement("link");l.rel="icon";
  l.href="data:image/svg+xml,"+encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='16' fill='#7c5cff'/><text x='32' y='45' font-size='38' text-anchor='middle'>⚡</text></svg>");
  document.head.appendChild(l);
  ["em","pw"].forEach(function(id){var e=document.getElementById(id);if(e)e.addEventListener("keydown",function(ev){if(ev.key==="Enter")go()})});
  var base=load;
  load=async function(){
    await base();
    document.querySelectorAll("#ql .it").forEach(function(row){
      if(!row.querySelector(".pill.bad")||row.querySelector(".retry"))return;
      var del=row.querySelector("button[onclick^=delP]");if(!del)return;
      var id=(del.getAttribute("onclick").match(/'([^']+)'/)||[])[1];if(!id)return;
      var b=document.createElement("button");b.className="btn o s retry";b.textContent="↻ Retry";
      b.onclick=async function(){await db.from("posts").update({status:"pending_generation",error:null}).eq("id",id);load()};
      del.parentNode.insertBefore(b,del);del.parentNode.insertBefore(document.createTextNode(" "),del);
    });
  };
  setInterval(function(){
    var q=document.getElementById("v-q");
    if(me&&!document.hidden&&q&&!q.classList.contains("hide"))load();
  },15000);
})();
