(function () {
  if (window.firebase && window.firebaseConfig && !window.firebase.apps.length) {
    window.firebase.initializeApp(window.firebaseConfig);
  }

  var STORAGE_KEY = "alc2101-portfolio-v1";
  var links = document.querySelectorAll(".menu a");
  var pages = document.querySelectorAll(".page");
  var firebaseDatabase = null;
  var cloudStore = null;
  var hasLoadedCloudStore = false;

  function readStore() {
    if (hasLoadedCloudStore && cloudStore) return JSON.parse(JSON.stringify(cloudStore));
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch (error) {
      return {};
    }
  }

  function writeStore(store) {
    cloudStore = JSON.parse(JSON.stringify(store));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    if (firebaseDatabase) {
      firebaseDatabase.ref(STORAGE_KEY).set(store).catch(function () {});
    }
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function paragraphs(value) {
    if (!value) return '<p class="empty-value">Aucune réponse saisie.</p>';
    return value.split(/\n\s*\n/).map(function (block) {
      return "<p>" + escapeHtml(block).replace(/\n/g, "<br>") + "</p>";
    }).join("");
  }

  function extractBetween(article, startIndex, endIndex) {
    var headings = article.querySelectorAll("h2");
    var heading = headings[startIndex];
    if (!heading) return "";
    var pieces = [];
    var node = heading.nextElementSibling;
    var stopHeading = endIndex === null ? null : headings[endIndex];
    while (node && node !== stopHeading) {
      if (node.classList && (node.classList.contains("pending") || node.classList.contains("lead") || node.classList.contains("card") || node.classList.contains("note") || node.tagName === "P")) {
        if (node.tagName === "P" && !node.classList.contains("lead")) {
          pieces.push(node.innerText.trim());
        }
      }
      if (node.tagName === "H3") pieces.push(node.innerText.trim());
      if (node.tagName === "P" && !node.classList.contains("lead") && !node.classList.contains("pending")) {
        pieces.push(node.innerText.trim());
      }
      if (node.tagName === "DIV" && node.classList.contains("card")) {
        pieces.push(node.querySelector("p") ? node.querySelector("p").innerText.trim() : node.innerText.trim());
      }
      node = node.nextElementSibling;
    }
    return pieces.join("\n\n");
  }

  function getSectionDefaults(article, fieldCount) {
    var headings = article.querySelectorAll("h2");
    var defaults = [];
    for (var index = 0; index < fieldCount; index += 1) {
      var heading = headings[index];
      if (!heading) {
        defaults.push("");
        continue;
      }
      var pieces = [];
      var node = heading.nextElementSibling;
      while (node && !/^H2$/.test(node.tagName)) {
        if (node.classList && node.classList.contains("pending")) {
          pieces.push("");
        } else if (node.tagName === "P") {
          pieces.push(node.innerText.trim());
        } else if (node.tagName === "H3") {
          pieces.push("## " + node.innerText.trim());
        } else if (node.tagName === "DIV") {
          var label = node.querySelector(".label");
          var text = node.innerText.trim();
          if (label) text = text.replace(label.innerText, "").trim();
          pieces.push(text);
        }
        node = node.nextElementSibling;
      }
      defaults.push(pieces.join("\n\n"));
    }
    return defaults;
  }

  function sectionNames() {
    return [
      "Journal d’apprentissage réflexif",
      "Synthèse personnelle des concepts clés",
      "Application pratique dans mon contexte",
      "Auto-évaluation et méta-cognition"
    ];
  }

  function bilanNames() {
    return [
      "Ce que j’ai le plus appris dans ce cours",
      "Les compétences que je peux réutiliser ailleurs",
      "Mon plus grand défi",
      "Mes prochaines étapes d’apprentissage"
    ];
  }

  function buildPortfolio() {
    var store = readStore();

    document.querySelectorAll(".page[id^='lecon-'], .page[id='bilan']").forEach(function (article) {
      var isBilan = article.id === "bilan";
      var names = isBilan ? bilanNames() : sectionNames();
      var defaults = getSectionDefaults(article, names.length);
      if (!store[article.id]) store[article.id] = {};

      names.forEach(function (name, index) {
        var key = String(index + 1);
        if (!store[article.id][key]) {
          store[article.id][key] = {
            text: defaults[index] || "",
            submitted: false,
            score: "",
            evaluation: ""
          };
        }
      });

      var lead = article.querySelector(".lead");
      var kicker = article.querySelector(".kicker");
      var h1 = article.querySelector("h1");
      article.innerHTML = "";
      if (kicker) article.appendChild(kicker);
      if (h1) article.appendChild(h1);
      if (lead) article.appendChild(lead);

      var editor = document.createElement("div");
      editor.className = "portfolio-sections";

      writeStore(store);

      names.forEach(function (name, index) {
        var key = String(index + 1);
        var card = document.createElement("section");
        card.className = "portfolio-section";
        card.dataset.key = key;
        card.innerHTML = '<div class="section-heading"><h2>' + escapeHtml((index + 1) + ". " + name) + '</h2><span class="status-badge"></span></div><div class="section-body"></div>';
        editor.appendChild(card);
        renderSection(article.id, key, card);
      });

      article.appendChild(editor);
      if (isBilan) {
        var warning = document.createElement("p");
        warning.className = "save-message";
        warning.textContent = "Vos réponses sont conservées automatiquement sur cet appareil.";
        article.appendChild(warning);
      }
    });

    writeStore(store);
  }

  function renderSection(pageId, key, card) {
    var store = readStore();
    var data = store[pageId][key];
    var body = card.querySelector(".section-body");
    var badge = card.querySelector(".status-badge");

    if (data.submitted && !card.dataset.editing) {
      badge.textContent = data.score ? "Soumis · Évalué " + data.score + "/20" : "Soumis";
      badge.className = "status-badge status-submitted";
      body.innerHTML = '<div class="submitted-answer">' + paragraphs(data.text) + '</div>';

      if (data.evaluation) {
        body.innerHTML += '<div class="evaluation-result"><span>Évaluation personnelle</span><strong>' + escapeHtml(data.score || "—") + '/20</strong><p>' + escapeHtml(data.evaluation).replace(/\n/g, "<br>") + '</p></div>';
      }

      body.innerHTML += '<div class="section-actions"><button type="button" class="button button-secondary edit-section">Modifier</button><button type="button" class="button button-evaluate evaluate-section">Évaluer</button></div>';
      body.querySelector(".edit-section").addEventListener("click", function () { openEditor(card); });
      body.querySelector(".evaluate-section").addEventListener("click", function () { openEvaluation(card); });
    } else {
      badge.textContent = data.submitted ? "Modification" : "À remplir";
      badge.className = "status-badge " + (data.submitted ? "status-editing" : "status-draft");
      body.innerHTML = '<label class="field-label" for="field-' + pageId + '-' + key + '">Votre réponse</label><textarea id="field-' + pageId + '-' + key + '" class="portfolio-field" rows="8" placeholder="Saisissez votre réponse ici...">' + escapeHtml(data.text) + '</textarea><div class="section-actions"><button type="button" class="button button-primary submit-section">Soumettre</button>' + (data.submitted ? '<button type="button" class="button button-secondary cancel-edit">Annuler</button>' : '') + '</div>';
      var textarea = body.querySelector("textarea");
      textarea.focus();
      textarea.setSelectionRange(textarea.value.length, textarea.value.length);

      body.querySelector(".submit-section").addEventListener("click", function () {
        if (!textarea.value.trim()) {
          textarea.setCustomValidity("Veuillez saisir une réponse avant de soumettre.");
          textarea.reportValidity();
          return;
        }
        textarea.setCustomValidity("");
        var currentStore = readStore();
        currentStore[pageId][key].text = textarea.value.trim();
        currentStore[pageId][key].submitted = true;
        writeStore(currentStore);
        delete card.dataset.editing;
        renderSection(pageId, key, card);
        updateMenuStatus(pageId);
      });

      textarea.addEventListener("input", function () { textarea.setCustomValidity(""); });
      var cancel = body.querySelector(".cancel-edit");
      if (cancel) cancel.addEventListener("click", function () {
        delete card.dataset.editing;
        renderSection(pageId, key, card);
      });
    }
  }

  function openEditor(card) {
    var article = card.closest(".page");
    card.dataset.editing = "true";
    renderSection(article.id, card.dataset.key, card);
  }

  function openEvaluation(card) {
    var article = card.closest(".page");
    var store = readStore();
    var data = store[article.id][card.dataset.key];
    var body = card.querySelector(".section-body");
    body.innerHTML = '<div class="evaluation-form"><label class="field-label" for="score-' + article.id + '-' + card.dataset.key + '">Note personnelle sur 20</label><input id="score-' + article.id + '-' + card.dataset.key + '" class="score-field" type="number" min="0" max="20" step="1" value="' + escapeHtml(data.score) + '" required><label class="field-label" for="eval-' + article.id + '-' + card.dataset.key + '">Commentaire d’évaluation</label><textarea id="eval-' + article.id + '-' + card.dataset.key + '" class="portfolio-field" rows="5" placeholder="Points forts, points à améliorer, prochaine action...">' + escapeHtml(data.evaluation) + '</textarea><div class="section-actions"><button type="button" class="button button-primary save-evaluation">Valider l’évaluation</button><button type="button" class="button button-secondary cancel-evaluation">Annuler</button></div></div>';

    body.querySelector(".save-evaluation").addEventListener("click", function () {
      var score = body.querySelector(".score-field");
      var evaluation = body.querySelector("textarea");
      if (!score.checkValidity()) {
        score.reportValidity();
        return;
      }
      var currentStore = readStore();
      currentStore[article.id][card.dataset.key].score = String(score.value);
      currentStore[article.id][card.dataset.key].evaluation = evaluation.value.trim();
      writeStore(currentStore);
      renderSection(article.id, card.dataset.key, card);
    });

    body.querySelector(".cancel-evaluation").addEventListener("click", function () {
      renderSection(article.id, card.dataset.key, card);
    });
  }

  function updateMenuStatus(pageId) {
    var store = readStore();
    var pageStore = store[pageId] || {};
    var values = Object.keys(pageStore).map(function (key) { return pageStore[key]; });
    var count = values.filter(function (item) { return item && item.submitted; }).length;
    var link = document.querySelector('.menu a[href="#' + pageId + '"]');
    if (!link) return;
    var oldTag = link.querySelector(".tag");
    if (oldTag) oldTag.remove();
    if (count > 0) {
      var tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = count + "/" + values.length + " soumis";
      link.querySelector("span:last-child").appendChild(document.createTextNode(" "));
      link.querySelector("span:last-child").appendChild(tag);
    }
  }

  function show(id) {
    var found = false;
    pages.forEach(function (page) {
      var on = page.id === id;
      page.classList.toggle("active", on);
      if (on) found = true;
    });
    if (!found) id = "accueil";
    pages.forEach(function (page) { page.classList.toggle("active", page.id === id); });
    links.forEach(function (link) {
      var on = link.getAttribute("href") === "#" + id;
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    var active = document.getElementById(id);
    if (active) document.title = active.dataset.title + " — Portfolio ALC2101";
  }

  function fromHash() {
    show((location.hash || "#accueil").slice(1));
  }

  function initializeCloudStore() {
    var initialized = false;

    if (!window.firebase || !window.firebaseConfig) {
      buildPortfolio();
      Object.keys(readStore()).forEach(updateMenuStatus);
      window.addEventListener("hashchange", fromHash);
      fromHash();
      return;
    }

    if (!firebase.apps.length) {
      firebase.initializeApp(window.firebaseConfig);
    }
    firebaseDatabase = firebase.database();
    firebaseDatabase.ref(STORAGE_KEY).on("value", function (snapshot) {
      cloudStore = snapshot.val() || {};
      hasLoadedCloudStore = true;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudStore));

      if (!initialized) {
        initialized = true;
        buildPortfolio();
        Object.keys(readStore()).forEach(updateMenuStatus);
        window.addEventListener("hashchange", fromHash);
        fromHash();
      } else {
        buildPortfolio();
        Object.keys(readStore()).forEach(updateMenuStatus);
      }
    });
  }

  initializeCloudStore();
})();
