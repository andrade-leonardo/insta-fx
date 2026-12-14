const CONFIG = {
  estiloInicial: "classico",
  colunas: { min: 3, max: 6, padrao: 3 },
  inclinacaoMaxima: 14,
  areaCentralSemInclinacao: 0.3,
  zoomMaximo: 5,
  passoZoomBotao: 1.5,
  passoZoomRoda: 1.15,
  zoomDuploClique: 2.5,
};

const fotos = embaralhar(window.FOTOS ?? []);

const visualizador = criarVisualizador();
iniciarEstilos();
iniciarColunas();
iniciarGaleria();

function iniciarGaleria() {
  const grade = document.getElementById("grade");
  document.getElementById("totalFotos").textContent = fotos.length;
  document.getElementById("vazio").hidden = fotos.length > 0;

  const revelar = criarRevelador();
  const fragmento = document.createDocumentFragment();

  fotos.forEach((foto, i) => {
    const item = document.createElement("figure");
    item.className = "item";
    item.dataset.indice = i;
    item.style.setProperty("--atraso", `${(i % 6) * 60}ms`);
    item.innerHTML = `
      <div class="moldura">
        <img src="${escapar(foto.src)}" alt="${escapar(foto.legenda)}" loading="lazy" decoding="async">
        <span class="etiqueta">Nº ${numero(i)}</span>
      </div>
      <figcaption>${escapar(foto.legenda)}</figcaption>`;
    fragmento.append(item);
    revelar(item);
  });

  grade.append(fragmento);
  grade.addEventListener("click", e => {
    const item = e.target.closest(".item");
    if (item) visualizador.abrir(Number(item.dataset.indice));
  });
}

function criarRevelador() {
  if (!("IntersectionObserver" in window)) return item => item.classList.add("visivel");

  const observador = new IntersectionObserver(entradas => {
    for (const entrada of entradas) {
      if (!entrada.isIntersecting) continue;
      entrada.target.classList.add("visivel");
      observador.unobserve(entrada.target);
    }
  }, { rootMargin: "0px 0px -8% 0px" });

  return item => observador.observe(item);
}

function iniciarEstilos() {
  const botoes = document.querySelectorAll(".estilos button");

  function aplicar(nome) {
    document.body.dataset.estilo = nome;
    botoes.forEach(b => b.classList.toggle("ativo", b.dataset.estilo === nome));
  }

  botoes.forEach(b => b.addEventListener("click", () => aplicar(b.dataset.estilo)));
  aplicar(CONFIG.estiloInicial);
}

function iniciarColunas() {
  const controle = document.getElementById("colunas");
  const valor = document.getElementById("colunasValor");
  const { min, max, padrao } = CONFIG.colunas;
  controle.min = min;
  controle.max = max;

  function aplicar(n) {
    n = limitar(Number(n) || padrao, min, max);
    document.documentElement.style.setProperty("--colunas", n);
    controle.value = valor.textContent = n;
    salvar("colunas", n);
  }

  controle.addEventListener("input", () => aplicar(controle.value));
  aplicar(ler("colunas"));
}

function criarVisualizador() {
  const lb = document.getElementById("lightbox");
  const carta = lb.querySelector(".carta");
  const imagem = carta.querySelector("img");
  const efeito = criarEfeitoCarta(carta, () => zoom.ativo());
  const zoom = criarZoom(lb, carta, imagem, () => efeito.soltar());
  let atual = 0;

  function abrir(i) {
    atual = (i + fotos.length) % fotos.length;
    const foto = fotos[atual];
    imagem.src = foto.src;
    lb.querySelector(".lb-num").textContent = `${numero(atual)} / ${numero(fotos.length - 1)}`;
    lb.querySelector(".lb-legenda").innerHTML = foto.link
      ? `${escapar(foto.legenda)} <a href="${escapar(foto.link)}" target="_blank" rel="noopener">ver no Instagram ↗</a>`
      : escapar(foto.legenda);
    zoom.zerar();
    lb.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function fechar() {
    lb.hidden = true;
    document.body.style.overflow = "";
    efeito.soltar();
    zoom.zerar();
  }

  const anterior = () => abrir(atual - 1);
  const proxima = () => abrir(atual + 1);

  lb.querySelector(".ant").addEventListener("click", e => { e.stopPropagation(); anterior(); });
  lb.querySelector(".prox").addEventListener("click", e => { e.stopPropagation(); proxima(); });
  lb.addEventListener("click", e => {
    if (!e.target.closest(".carta, a, .seta, .zoom")) fechar();
  });

  const atalhos = {
    Escape: fechar,
    ArrowLeft: anterior,
    ArrowRight: proxima,
    "+": zoom.aumentar,
    "=": zoom.aumentar,
    "-": zoom.diminuir,
    "0": zoom.zerar,
  };
  document.addEventListener("keydown", e => {
    if (!lb.hidden) atalhos[e.key]?.();
  });

  return { abrir };
}

function criarEfeitoCarta(carta, estaComZoom) {
  const { inclinacaoMaxima, areaCentralSemInclinacao } = CONFIG;
  let quadro = 0;

  function inclinar(e) {
    if (estaComZoom()) return;
    const { clientX, clientY } = e;

    cancelAnimationFrame(quadro);
    quadro = requestAnimationFrame(() => {
      const r = carta.getBoundingClientRect();
      const dx = (clientX - (r.left + r.width / 2)) / (carta.offsetWidth / 2);
      const dy = (clientY - (r.top + r.height / 2)) / (carta.offsetHeight / 2);
      const distancia = Math.min(1, Math.max(Math.abs(dx), Math.abs(dy)));
      const t = Math.max(0, (distancia - areaCentralSemInclinacao) / (1 - areaCentralSemInclinacao));
      const forca = t * t * (3 - 2 * t);

      carta.classList.add("ativa");
      carta.style.setProperty("--ry", `${-dx * forca * inclinacaoMaxima}deg`);
      carta.style.setProperty("--rx", `${dy * forca * inclinacaoMaxima}deg`);
      carta.style.setProperty("--ang", `${Math.atan2(-dx, dy) * 180 / Math.PI}deg`);
      carta.style.setProperty("--o", forca.toFixed(3));
    });
  }

  function soltar() {
    cancelAnimationFrame(quadro);
    carta.classList.remove("ativa");
    ["--rx", "--ry", "--o"].forEach(p => carta.style.removeProperty(p));
  }

  carta.addEventListener("pointermove", inclinar);
  carta.addEventListener("pointerleave", soltar);
  return { soltar };
}

function criarZoom(lb, carta, imagem, aoAmpliar) {
  const valor = lb.querySelector(".zoom-valor");
  let escala = 1;
  let x = 0;
  let y = 0;
  let arrasto = null;

  function aplicar() {
    const limiteX = (escala - 1) * carta.offsetWidth / 2;
    const limiteY = (escala - 1) * carta.offsetHeight / 2;
    x = limitar(x, -limiteX, limiteX);
    y = limitar(y, -limiteY, limiteY);
    imagem.style.transform = `translate(${x}px, ${y}px) scale(${escala})`;
    carta.classList.toggle("com-zoom", escala > 1);
    valor.textContent = `${Math.round(escala * 100)}%`;
  }

  function definir(nova, cx = 0, cy = 0) {
    nova = limitar(nova, 1, CONFIG.zoomMaximo);
    if (nova > 1 && escala === 1) aoAmpliar();
    x = cx - (cx - x) * (nova / escala);
    y = cy - (cy - y) * (nova / escala);
    escala = nova;
    aplicar();
  }

  function pontoRelativo(e) {
    const r = carta.getBoundingClientRect();
    return [e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)];
  }

  const zerar = () => { escala = 1; x = 0; y = 0; aplicar(); };
  const aumentar = () => definir(escala * CONFIG.passoZoomBotao);
  const diminuir = () => definir(escala / CONFIG.passoZoomBotao);
  const acoesBotoes = { "+": aumentar, "-": diminuir, "0": zerar };

  lb.querySelectorAll(".zoom button").forEach(botao => {
    botao.addEventListener("click", e => {
      e.stopPropagation();
      acoesBotoes[botao.dataset.zoom]();
    });
  });

  carta.addEventListener("wheel", e => {
    e.preventDefault();
    const passo = e.deltaY < 0 ? CONFIG.passoZoomRoda : 1 / CONFIG.passoZoomRoda;
    definir(escala * passo, ...pontoRelativo(e));
  }, { passive: false });

  carta.addEventListener("dblclick", e => {
    escala > 1 ? zerar() : definir(CONFIG.zoomDuploClique, ...pontoRelativo(e));
  });

  carta.addEventListener("pointerdown", e => {
    if (escala === 1) return;
    e.preventDefault();
    arrasto = { x: e.clientX - x, y: e.clientY - y };
    carta.setPointerCapture(e.pointerId);
    carta.classList.add("arrastando");
  });

  carta.addEventListener("pointermove", e => {
    if (!arrasto) return;
    x = e.clientX - arrasto.x;
    y = e.clientY - arrasto.y;
    aplicar();
  });

  for (const fim of ["pointerup", "pointercancel"]) {
    carta.addEventListener(fim, () => {
      arrasto = null;
      carta.classList.remove("arrastando");
    });
  }

  return { zerar, aumentar, diminuir, ativo: () => escala > 1 };
}

function embaralhar(lista) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function numero(i) {
  return String(i + 1).padStart(2, "0");
}

function limitar(valor, min, max) {
  return Math.min(max, Math.max(min, valor));
}

function escapar(texto) {
  const entidades = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(texto ?? "").replace(/[&<>"']/g, c => entidades[c]);
}

function ler(chave) {
  try { return localStorage.getItem(chave); } catch { return null; }
}

function salvar(chave, valor) {
  try { localStorage.setItem(chave, valor); } catch {}
}
