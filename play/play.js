// A página do comprador (/play/): quem lê o QR da última página de uma partitura cai aqui (pipeline/comprador.py).
// O endereço traz o código do título em utm_campaign; o titulos.json diz o resto. Nada do endereço entra na página sem passar por ele.
(async () => {
  const q = new URLSearchParams(location.search), $ = id => document.getElementById(id);
  const el = (tag, props, ...filhos) => {
    const x = Object.assign(document.createElement(tag), props);
    x.append(...filhos);
    return x;
  };
  const cartao = (titulo, ...filhos) => el("section", {className: "cartao"}, el("h2", {textContent: titulo}), ...filhos);
  const p = (texto, className = "") => el("p", {textContent: texto, className});
  const maiuscula = t => t[0].toUpperCase() + t.slice(1);
  let d;
  try {
    const r = await fetch("titulos.json");
    if (!r.ok) throw new Error(r.status);
    d = await r.json();
  } catch (e) {
    $("versao").textContent = "This page did not load completely. Please check your connection and reload it.";
    return;
  }
  const NIVEIS = {Beg: "Beginner", Easy: "Easy", Int: "Intermediate", Adv: "Advanced"};
  // "loja=jw": a casa onde a pessoa comprou não quer ver o nome das outras. Só o que ela vende, sem botão nenhum
  const discreta = q.get("loja") === "jw";
  if (discreta) document.querySelector("footer").hidden = true;
  const doPdf = q.get("utm_source") === "pdf";
  const preferidas = discreta ? (d.lojas.j ? "j" : "") : doPdf ? "pdm" : "mpd";
  const email = (assunto, linhas) => `mailto:${d.email}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(linhas.join("\n"))}`;
  const nome = c => d.musicas[d.titulos[c][0]][0];
  const versao = c => d.formas[d.titulos[c][1]][0];
  const sons = [];

  const relogio = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  function tocador([arquivo, toca, ouve, segundos, cliques, compassos], dueto) {
    const som = new Audio(), aviso = p("");
    som.preload = "none";
    som.src = d.audio + arquivo;
    som.preservesPitch = som.webkitPreservesPitch = true;
    sons.push(som);
    const botao = el("button", {type: "button", className: "play", ariaLabel: "Play"});
    const barra = el("input", {type: "range", min: 0, max: segundos, step: 0.1, value: 0, ariaLabel: "Position"});
    const tempo = el("span", {className: "t"});
    const mostra = s => { tempo.textContent = `${relogio(s)} / ${relogio(segundos)}`; };
    mostra(0);
    const tocando = sim => { botao.classList.toggle("toca-agora", sim); botao.ariaLabel = sim ? "Pause" : "Play"; };
    botao.onclick = () => {
      if (!som.paused) return som.pause();
      sons.forEach(x => x !== som && x.pause());
      aviso.textContent = "";
      som.play().catch(e => { if (e.name !== "AbortError") aviso.textContent = "The track did not load. Please try again in a moment."; });
    };
    som.onplay = () => tocando(true);
    som.onpause = som.onended = () => tocando(false);
    som.ontimeupdate = () => { barra.value = som.currentTime; mostra(som.currentTime); };
    barra.oninput = () => { som.currentTime = +barra.value; mostra(+barra.value); };
    const ritmos = [60, 80, 100].map(v => el("button", {type: "button", textContent: `${v}%`, ariaPressed: String(v === 100)}));
    ritmos.forEach((b, i) => b.onclick = () => {
      som.playbackRate = som.defaultPlaybackRate = [0.6, 0.8, 1][i];
      ritmos.forEach(x => { x.ariaPressed = String(x === b); });
    });
    const vel = el("div", {className: "vel", role: "group", ariaLabel: "Speed"}, ...ritmos);
    const entrada = cliques ? `The music starts right after the ${cliques} clicks.`
      : `You come in after ${compassos} bar${compassos === 1 ? "" : "s"}.`;
    return el("div", {className: "faixa"}, ...(dueto ? [p(`You play ${toca}, you hear ${ouve}.`)] : []),
      el("div", {className: "toca"}, botao, barra, tempo), vel, p(entrada, "dados"), aviso);
  }

  function linha(c) {
    const [id, , , vende] = d.titulos[c], loja = [...preferidas].find(l => vende.includes(l)), slug = d.musicas[id][2];
    const peca = discreta || !slug ? el("span", {textContent: nome(c)})
      : el("a", {href: `../sheet-music/${slug}/#${c}`, textContent: nome(c)});
    return el("div", {className: "linha"}, peca,
      ...(loja ? [el("a", {href: `../s/${c}/?c=play&loja=${d.lojas[loja][0]}`, textContent: d.lojas[loja][1]})] : []));
  }

  // Uma linha por música, que não a da pessoa: há protegidas com um arranjo para cada loja, e vale o da loja preferida
  function unicas(codigos, id) {
    const posto = c => ([...preferidas].findIndex(l => d.titulos[c][3].includes(l)) + 1) || 9, porNome = new Map();
    for (const c of codigos) {
      const t = nome(c);
      if (t === (d.musicas[id] || [])[0] || (discreta && !d.titulos[c][3].includes("j"))) continue;
      if (!porNome.has(t) || posto(c) < posto(porNome.get(t))) porNome.set(t, c);
    }
    return [...porNome.values()];
  }

  // Quem comprou uma de Natal vê as de Natal e as do ano todo, alternadas; de outubro a dezembro, todo mundo
  function proximas(forma, nivel, id) {
    const [ano, natal] = d.mais[`${forma} ${nivel}`] || d.mais[`${forma} Easy`] || d.mais[`${forma} Beg`] || [[], []];
    const comNatal = new Date().getMonth() >= 9 || (d.musicas[id] || [])[3];
    const a = unicas(ano, id), b = comNatal ? unicas(natal, id) : [], saida = [];
    while (saida.length < 8 && (a.length || b.length)) saida.push(...b.splice(0, 1), ...a.splice(0, 1));
    return saida.slice(0, 8);
  }

  function cartaoDasProximas(forma, nivel, id) {
    const pecas = proximas(forma, nivel, id), [, conjunto, , slug] = d.formas[forma] || ["", "", "", ""];
    const livros = discreta ? [] : Object.values(d.livros).filter(l => l[1] === forma && l[2]);
    if (!pecas.length && !livros.length) return [];
    const facil = ["Int", "Adv"].includes(nivel) ? "" : "easy ";
    const pe = discreta ? (d.lojas.j ? [] : [p(`Search for ${d.arranjador} where you bought this piece.`, "pe")])
      : slug ? [el("p", {className: "pe"}, el("a", {href: `../instruments/${slug}/`, textContent: `See all the ${conjunto}`}))] : [];
    return [cartao(`More ${facil}${conjunto}`, ...pecas.map(linha),
      ...livros.map(([titulo, , url]) => el("div", {className: "linha"}, el("span", {textContent: `The book: ${titulo}`}),
        el("a", {href: url, textContent: d.lojas.p[1]}))), ...pe)];
  }

  function cartoesDosPresentes(c) {  // só com [comprador] presentes: o pedido sai pelo e-mail da pessoa
    const [id, forma, nivel] = d.titulos[c], opcoes = ((d.presentes || {})[`${forma} ${nivel}`] || []).filter(x => d.titulos[x][0] !== id).slice(0, 3);
    if (!d.presentes) return [];
    const tenho = `I have: ${nome(c)} (${versao(c)})`, saida = [];
    if (opcoes.length) {
      const botao = el("a", {className: "botao", textContent: "Send it to me"});
      const escolher = x => { botao.href = email("My free piece", [tenho, `Please send me: ${nome(x)} (${versao(x)})`]); };
      escolher(opcoes[0]);
      saida.push(cartao("Your next piece, free", ...opcoes.map((x, i) => {
        const bola = el("input", {type: "radio", name: "presente", checked: !i, onchange: () => escolher(x)});
        return el("label", {className: "opcao"}, bola, ` ${nome(x)}`);
      }), el("p", {}, botao), p("Your email app opens with the message ready to send.", "dados")));
    }
    saida.push(cartao("Three arrangements? The book is on me", el("p", {}, "Tell me which three you have, and I will send you a book for your instrument. ",
      el("a", {href: email("Three arrangements", [`1. ${nome(c)} (${versao(c)})`, "2. ", "3. ", "", "Where I bought them: "]), textContent: "Write to me"}))));
    return saida;
  }

  function pedir(instrumento) {
    return cartao("Looking for a piece you can’t find?", el("p", {}, `Tell me which one. I may arrange it${instrumento ? ` for ${instrumento}` : ""}. `,
      el("a", {href: email("A piece I would like to play", ["Piece: ", `Instrument: ${instrumento}`]), textContent: "Write to me"})));
  }

  function mostrar(c) {
    sons.splice(0).forEach(x => x.pause());
    const [id, forma, nivel, , faixa] = d.titulos[c], faixas = d.faixas[faixa] || [];
    $("ola").hidden = false;
    $("musica").textContent = nome(c);
    $("versao").textContent = [d.musicas[id][1], versao(c), NIVEIS[nivel]].filter(Boolean).join(" · ");
    const tocar = faixas.length ? [cartao(faixas.length > 1 ? "Play along with the other part" : "Play along with the piano",
      ...faixas.map(f => tocador(f, faixas.length > 1)))]
      : q.get("audio") && c === q.get("utm_campaign") ? [cartao("Play along", p("Your track is on its way. Please open this page again in a few hours."))] : [];
    $("cartoes").replaceChildren(...tocar, ...cartoesDosPresentes(c), ...cartaoDasProximas(forma, nivel, id));
    $("depois").replaceChildren(...(d.email ? [pedir(d.formas[forma][2])] : []));
    $("chamada").textContent = "Have another one of our arrangements?";
  }

  // Sem código: a pessoa diz o que tem, pela música e pela versão
  const porMusica = {};
  Object.entries(d.titulos).forEach(([c, [id]]) => (porMusica[id] = porMusica[id] || []).push(c));
  const opcao = (value, textContent) => el("option", {value, textContent});
  function versoes(id) {
    const lista = (porMusica[id] || []).map(c => [c, `${versao(c)} · ${NIVEIS[d.titulos[c][2]]}`]).sort((a, b) => a[1].localeCompare(b[1]));
    $("qual").replaceChildren(opcao("", "Choose…"), ...lista.map(x => opcao(...x)));
    $("qual").disabled = !lista.length;
  }
  $("peca").append(opcao("", "Choose…"), ...Object.keys(porMusica).sort((a, b) => d.musicas[a][0].localeCompare(d.musicas[b][0]))
    .map(id => opcao(id, d.musicas[id][0])));
  versoes("");
  $("peca").onchange = () => versoes($("peca").value);
  $("qual").onchange = () => {
    const c = $("qual").value;
    if (!c) return;
    history.replaceState(null, "", `?piece=${c}`);
    mostrar(c);
    $("outra").open = false;
    scrollTo({top: 0});
  };

  const codigo = (q.get("utm_campaign") || q.get("piece") || "").toLowerCase(), livro = d.livros[codigo];
  if (Object.hasOwn(d.titulos, codigo)) return mostrar(codigo);
  if (livro && Object.hasOwn(d.livros, codigo)) {  // comprou um livro: as peças soltas e os outros livros do instrumento
    $("musica").textContent = livro[0];
    delete d.livros[codigo];
    const nivel = /begin/i.test(livro[0]) ? "Beg" : "Easy";
    $("cartoes").replaceChildren(...cartaoDasProximas(livro[1], d.mais[`${livro[1]} ${nivel}`] ? nivel : "Int", ""));
    if (d.email) $("depois").replaceChildren(pedir((d.formas[livro[1]] || [])[2] || ""));
    return;
  }
  const id = codigo.split("-").slice(0, 2).join("-").toUpperCase();
  $("ola").hidden = !doPdf;
  $("outra").open = true;
  $("chamada").textContent = "Which one do you have?";
  if (Object.hasOwn(d.musicas, id)) {
    $("musica").textContent = d.musicas[id][0];
    $("peca").value = id;
    versoes(id);
  } else {
    $("musica").textContent = doPdf ? "Your music" : "Already have one of our arrangements?";
  }
  $("versao").textContent = "Choose it below to find the music to play along with and your next pieces.";
  if (d.email) $("depois").replaceChildren(pedir(""));
})();
