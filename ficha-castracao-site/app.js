/* Ficha de Controle – Castração
 * Banco local: IndexedDB do navegador (funciona abrindo o index.html direto, sem servidor).
 * Planilhas: SheetJS (vendor/xlsx.full.min.js).
 */
'use strict';

// ---------- Campos ----------
// A ordem importa na detecção: campos mais específicos primeiro.
const CAMPOS = [
  { key: 'microchip',   label: 'Microchip',           busca: [/chip/] },
  { key: 'raca',        label: 'Raça',                busca: [/^raca/] },
  { key: 'especie',     label: 'Espécie',             busca: [/especie/] },
  { key: 'sexo',        label: 'Sexo',                busca: [/^sexo/] },
  { key: 'cpf',         label: 'CPF',                 busca: [/cpf/, /^doc/, /^rg$/] },
  { key: 'telefone',    label: 'Telefone',            busca: [/telefone/, /^tel\b/, /celular/, /whats/, /^fone/, /contato/] },
  { key: 'idade',       label: 'Idade',               busca: [/^idade/, /nasc/] },
  { key: 'data',        label: 'Data da castração',   busca: [/^data/] },
  { key: 'cidade',      label: 'Cidade',              busca: [/^cidade/, /^municipio/] },
  { key: 'observacoes', label: 'Observações',         busca: [/^obs/] },
  { key: 'duvidas',     label: 'Conferir (dúvida)',   busca: [/^conferir/, /^duvida/] },
  { key: 'senha',       label: 'Senha',               busca: [/senha/, /^n[ou°º.]*\s*(da\s*)?(ficha|senha)?$/, /^ficha$/, /^numero$/, /^ordem$/] },
  { key: 'responsavel', label: 'Nome do responsável', busca: [/respons/, /tutor/, /propriet/, /^dono/] },
  { key: 'animal',      label: 'Nome do animal',      busca: [/animal/, /^(nome do )?pet$/, /^nome$/] },
];
const PRINCIPAIS = ['senha', 'responsavel', 'animal', 'microchip'];
const ORDEM_EXPORT = ['senha', 'responsavel', 'cpf', 'animal', 'microchip', 'data', 'cidade', 'especie', 'sexo', 'raca', 'idade', 'telefone', 'observacoes', 'duvidas', 'origem'];
const ROTULO = Object.fromEntries(CAMPOS.map(c => [c.key, c.label]));
ROTULO.origem = 'Origem';

const $ = s => document.querySelector(s);
const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const limpar = v => (v == null ? '' : String(v).trim());
// datas ficam guardadas como AAAA-MM-DD e aparecem como DD/MM/AAAA
const dataBR = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}/${m[2]}/${m[1]}` : (iso || ''); };
function dataISO(txt) {
  const s = limpar(txt);
  let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2}|\d{4})$/.exec(s);
  if (m) { const ano = m[3].length === 2 ? '20' + m[3] : m[3]; return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return s;
}
const compara = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'pt-BR', { numeric: true, sensitivity: 'base' });

// acao (opcional): { texto: 'Desfazer', fn: async () => {...} } vira um botão dentro do aviso
function toast(msg, acao) {
  const t = $('#toast');
  t.replaceChildren(document.createTextNode(msg));
  if (acao) {
    const b = document.createElement('button');
    b.className = 'toast-acao'; b.textContent = acao.texto;
    b.onclick = async () => { t.classList.remove('visivel'); await acao.fn(); };
    t.appendChild(b);
  }
  t.classList.add('visivel');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('visivel'), acao ? 8000 : 3500);
}

// ---------- Banco (IndexedDB) ----------
const DB = {
  db: null,
  abrir() {
    return new Promise((ok, erro) => {
      const req = indexedDB.open('fichaCastracao', 1);
      req.onupgradeneeded = () => {
        const st = req.result.createObjectStore('animais', { keyPath: 'id', autoIncrement: true });
        st.createIndex('microchip', 'microchip');
        st.createIndex('senha', 'senha');
      };
      req.onsuccess = () => { this.db = req.result; ok(); };
      req.onerror = () => erro(req.error);
    });
  },
  tx(modo, fn) {
    return new Promise((ok, erro) => {
      const t = this.db.transaction('animais', modo);
      const st = t.objectStore('animais');
      let resultado;
      Promise.resolve(fn(st)).then(r => { resultado = r; });
      t.oncomplete = () => ok(resultado);
      t.onerror = () => erro(t.error);
      t.onabort = () => erro(t.error);
    });
  },
  todos() {
    return this.tx('readonly', st => new Promise(ok => { const r = st.getAll(); r.onsuccess = () => ok(r.result); }));
  },
  salvar(reg) {
    return this.tx('readwrite', st => new Promise(ok => { const r = st.put(reg); r.onsuccess = () => ok(r.result); }));
  },
  salvarVarios(regs) {
    return this.tx('readwrite', st => { regs.forEach(r => st.put(r)); });
  },
  excluir(id) {
    return this.tx('readwrite', st => { st.delete(id); });
  },
  limparTudo() {
    return this.tx('readwrite', st => { st.clear(); });
  },
};

let registros = [];   // cópia em memória
async function recarregar() {
  registros = await DB.todos();
  $('#totalRegistros').textContent = registros.length;
  atualizarFiltroOrigem();
  renderLista();
}

// ---------- Abas ----------
document.querySelectorAll('.aba').forEach(b => b.addEventListener('click', () => irPara(b.dataset.aba)));
function irPara(aba) {
  document.querySelectorAll('.aba').forEach(b => b.classList.toggle('ativa', b.dataset.aba === aba));
  document.querySelectorAll('.painel').forEach(p => p.classList.toggle('ativo', p.id === 'aba-' + aba));
  if (aba === 'form' && !form.id.value && !form.senha.value) form.senha.value = proximaSenha();
}

// ---------- Lista ----------
let ordem = { col: 'senha', dir: 1 };
document.querySelectorAll('#tabela th[data-col]').forEach(th => th.addEventListener('click', () => {
  const col = th.dataset.col;
  ordem = ordem.col === col ? { col, dir: -ordem.dir } : { col, dir: 1 };
  renderLista();
}));
$('#busca').addEventListener('input', renderLista);
$('#filtroOrigem').addEventListener('change', renderLista);
$('#soDuvida').addEventListener('change', renderLista);

// ---------- Dúvidas de leitura (campos em amarelo) ----------
// r.duvidas = lista de campos a conferir, ex.: ['cpf', 'animal']
const temDuvida = r => Array.isArray(r.duvidas) && r.duvidas.length > 0;
const duvidaEm = (r, campo) => temDuvida(r) && r.duvidas.includes(campo);
function lerDuvidas(texto) {
  if (Array.isArray(texto)) return texto;
  const campos = String(texto || '').split(/[,;/|]+/).map(p => detectarCampo(p) || (norm(p) === 'ordem' ? 'senha' : null)).filter(Boolean);
  return [...new Set(campos)];
}
const rotulosDuvida = r => (temDuvida(r) ? r.duvidas.map(k => ROTULO[k] || k).join(', ') : '');

function filtrados() {
  const q = norm($('#busca').value);
  const qDig = q.replace(/\D/g, '');
  const origem = $('#filtroOrigem').value;
  const cidade = $('#filtroCidade').value;
  const dataF = $('#filtroData').value;
  const soDuvida = $('#soDuvida').checked;
  return registros
    .filter(r => !origem || r.origem === origem)
    .filter(r => !cidade || r.cidade === cidade)
    .filter(r => !dataF || r.data === dataF)
    .filter(r => !soDuvida || temDuvida(r))
    .filter(r => {
      if (!q) return true;
      if ([...PRINCIPAIS, 'cpf', 'cidade'].some(k => norm(r[k]).includes(q))) return true;
      if (dataBR(r.data).includes(q)) return true;
      return qDig.length >= 3 && ['microchip', 'cpf'].some(k => String(r[k] || '').replace(/\D/g, '').includes(qDig));
    })
    .sort((a, b) => compara(a[ordem.col], b[ordem.col]) * ordem.dir || compara(a.senha, b.senha));
}

function chipSuspeito(chip) {
  return chip && !/^\d{15}$/.test(String(chip).replace(/\s/g, ''));
}

function renderLista() {
  const lista = filtrados();
  document.querySelectorAll('#tabela th[data-col]').forEach(th => {
    th.classList.toggle('asc', th.dataset.col === ordem.col && ordem.dir === 1);
    th.classList.toggle('desc', th.dataset.col === ordem.col && ordem.dir === -1);
  });
  const contagemChip = contarChips();
  const LIMITE = 1000;
  const tbody = $('#tabela tbody');
  tbody.replaceChildren(...lista.slice(0, LIMITE).map(r => {
    const tr = document.createElement('tr');
    const dup = r.microchip && contagemChip.get(r.microchip) > 1;
    const celulas = [
      ['senha'], ['responsavel'], ['cpf'], ['animal'],
      ['microchip', 'chip' + (dup || chipSuspeito(r.microchip) ? ' alerta' : ''),
        dup ? 'Microchip repetido em outro cadastro' : chipSuspeito(r.microchip) ? 'Microchip não tem 15 dígitos' : ''],
      ['data'], ['cidade'], ['especie'], ['sexo'], ['origem'],
    ];
    if (temDuvida(r)) tr.className = 'linha-duvida';
    for (const [campo, cls, title] of celulas) {
      const td = document.createElement('td');
      td.textContent = campo === 'data' ? dataBR(r.data) : (r[campo] || '');
      const classes = [cls];
      let dica = title || '';
      if (duvidaEm(r, campo)) {
        classes.push('duvida');
        dica = ('Leitura com dúvida — confira na ficha original. ' + (r.observacoes || '')).trim();
      }
      if (EDITAVEIS.includes(campo)) {
        classes.push('editavel');
        dica = (dica ? dica + '\n' : '') + 'Clique para corrigir';
        td.onclick = () => editarCelula(td, r, campo);
      }
      td.className = classes.filter(Boolean).join(' ');
      if (dica) td.title = dica;
      tr.appendChild(td);
    }
    const td = document.createElement('td');
    const box = document.createElement('div');
    box.className = 'acoes-linha';
    const ed = document.createElement('button'); ed.className = 'sec mini'; ed.textContent = 'Editar';
    ed.onclick = () => editar(r);
    const ex = document.createElement('button'); ex.className = 'perigo mini'; ex.textContent = 'Excluir';
    ex.onclick = async () => {
      if (!confirm(`Excluir o cadastro de "${r.animal}" (senha ${r.senha})?`)) return;
      await DB.excluir(r.id); await recarregar(); toast('Cadastro excluído.');
    };
    box.append(ed, ex); td.appendChild(box); tr.appendChild(td);
    return tr;
  }));
  $('#loteQtd').textContent = lista.length;
  const extra = lista.length > LIMITE ? ` — mostrando os primeiros ${LIMITE}, use a busca para achar os demais` : '';
  const nDuvida = registros.filter(temDuvida).length;
  $('#infoLista').textContent = registros.length
    ? `${lista.length} de ${registros.length} cadastros${extra}. Clique em qualquer dado para corrigir (Enter salva, Esc cancela) — ou use "Editar" para o cadastro completo. Clique no título da coluna para ordenar.` +
      (nDuvida ? ` Campos em amarelo: leitura com dúvida (${nDuvida} cadastros) — passe o mouse para ver o motivo.` : '')
    : 'Nenhum cadastro ainda. Use "Novo cadastro" ou "Importar planilha".';
}

// ---------- Corrigir direto na tabela ----------
const EDITAVEIS = ['senha', 'responsavel', 'cpf', 'animal', 'microchip', 'data', 'cidade', 'especie', 'sexo'];
const OPCOES = { especie: ['', 'Canina', 'Felina'], sexo: ['', 'Macho', 'Fêmea'] };
const OBRIGATORIOS = ['senha', 'responsavel', 'animal'];

function editarCelula(td, r, campo) {
  if (td.querySelector('input, select')) return;
  let el;
  if (OPCOES[campo]) {
    el = document.createElement('select');
    const ops = OPCOES[campo].includes(r[campo] || '') ? OPCOES[campo] : [...OPCOES[campo], r[campo]];
    el.append(...ops.map(o => new Option(o, o)));
  } else {
    el = document.createElement('input');
    if (campo === 'data') el.type = 'date';
    if (campo === 'cidade') el.setAttribute('list', 'listaCidades');
  }
  el.className = 'edicao-celula';
  el.value = r[campo] || '';
  td.replaceChildren(el);
  el.focus();
  if (el.select && el.type !== 'date') el.select();

  let terminado = false;
  const cancelar = () => { terminado = true; renderLista(); };
  const salvar = async () => {
    if (terminado) return;
    terminado = true;
    let valor = limpar(el.value);
    if (campo === 'microchip') valor = valor.replace(/\s/g, '');
    const antes = r[campo] || '';
    if (valor === antes) { renderLista(); return; }
    if (OBRIGATORIOS.includes(campo) && !valor) { alert(`${ROTULO[campo]} não pode ficar vazio.`); renderLista(); return; }
    const avisos = [];
    if (campo === 'microchip' && valor) {
      const outro = registros.find(x => x.microchip === valor && x.id !== r.id);
      if (outro) avisos.push(`O microchip ${valor} já está no cadastro de "${outro.animal}" (senha ${outro.senha}).`);
      if (chipSuspeito(valor)) avisos.push('O microchip não tem 15 dígitos.');
    }
    if (campo === 'senha') {
      const outro = registros.find(x => norm(x.senha) === norm(valor) && x.id !== r.id);
      if (outro) avisos.push(`A senha ${valor} já é usada por "${outro.animal}" (${outro.responsavel}).`);
    }
    if (avisos.length && !confirm(avisos.join('\n') + '\n\nSalvar mesmo assim?')) { renderLista(); return; }

    const original = { ...r };
    const novo = { ...r, [campo]: valor, atualizadoEm: new Date().toISOString() };
    if (duvidaEm(r, campo)) {           // corrigiu/confirmou o campo em amarelo
      novo.duvidas = r.duvidas.filter(k => k !== campo);
      if (!novo.duvidas.length) delete novo.duvidas;
    }
    await DB.salvar(novo);
    await recarregar();
    const mostra = v => (campo === 'data' ? dataBR(v) : v) || '(vazio)';
    toast(`${ROTULO[campo]} de "${novo.animal}": ${mostra(antes)} → ${mostra(valor)}`, {
      texto: 'Desfazer',
      fn: async () => { await DB.salvar(original); await recarregar(); toast('Alteração desfeita.'); },
    });
  };
  el.addEventListener('click', e => e.stopPropagation());
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); salvar(); }
    else if (e.key === 'Escape') { e.preventDefault(); cancelar(); }
  });
  el.addEventListener('blur', salvar);
  if (el.tagName === 'SELECT') el.addEventListener('change', salvar);
}

function contarChips() {
  const m = new Map();
  for (const r of registros) if (r.microchip) m.set(r.microchip, (m.get(r.microchip) || 0) + 1);
  return m;
}

function atualizarFiltroOrigem() {
  const sel = $('#filtroOrigem');
  const atual = sel.value;
  const origens = [...new Set(registros.map(r => r.origem).filter(Boolean))].sort(compara);
  sel.replaceChildren(new Option('Todas as origens', ''), ...origens.map(o => new Option(o, o)));
  sel.value = origens.includes(atual) ? atual : '';

  const cidades = [...new Set(registros.map(r => r.cidade).filter(Boolean))].sort(compara);
  const selC = $('#filtroCidade'), atualC = selC.value;
  selC.replaceChildren(new Option('Todas as cidades', ''), ...cidades.map(c => new Option(c, c)));
  selC.value = cidades.includes(atualC) ? atualC : '';
  $('#listaCidades').replaceChildren(...cidades.map(c => new Option(c)));

  const datas = [...new Set(registros.map(r => r.data).filter(Boolean))].sort().reverse();
  const selD = $('#filtroData'), atualD = selD.value;
  selD.replaceChildren(new Option('Todas as datas', ''), ...datas.map(d => new Option(dataBR(d), d)));
  selD.value = datas.includes(atualD) ? atualD : '';
}
$('#filtroCidade').addEventListener('change', renderLista);
$('#filtroData').addEventListener('change', renderLista);

// ---------- Preencher cidade e data em vários cadastros ----------
$('#btnLote').onclick = () => {
  const painel = $('#painelLote');
  painel.hidden = !painel.hidden;
  if (!painel.hidden) {
    if (!$('#loteCidade').value) $('#loteCidade').value = localStorage.getItem('ultimaCidade') || '';
    if (!$('#loteData').value) $('#loteData').value = localStorage.getItem('ultimaData') || '';
    $('#loteCidade').focus();
  }
};
$('#btnFecharLote').onclick = () => { $('#painelLote').hidden = true; };
$('#btnAplicarLote').onclick = async () => {
  const cidade = limpar($('#loteCidade').value);
  const data = $('#loteData').value;
  const soVazios = $('#loteSoVazios').checked;
  if (!cidade && !data) { alert('Preencha a cidade, a data ou as duas.'); return; }
  const lista = filtrados();
  const agora = new Date().toISOString();
  const alterados = [];
  for (const r of lista) {
    const novo = { ...r };
    if (cidade && (!soVazios || !r.cidade)) novo.cidade = cidade;
    if (data && (!soVazios || !r.data)) novo.data = data;
    if (novo.cidade !== r.cidade || novo.data !== r.data) { novo.atualizadoEm = agora; alterados.push(novo); }
  }
  if (!alterados.length) { toast('Nada a mudar: esses cadastros já têm cidade e data.'); return; }
  const oque = [cidade && `cidade "${cidade}"`, data && `data ${dataBR(data)}`].filter(Boolean).join(' e ');
  if (!confirm(`Colocar ${oque} em ${alterados.length} cadastro(s)?` + (soVazios ? '' : '\nAtenção: vai substituir o que já estiver preenchido.'))) return;
  await DB.salvarVarios(alterados);
  if (cidade) localStorage.setItem('ultimaCidade', cidade);
  if (data) localStorage.setItem('ultimaData', data);
  await recarregar();
  $('#painelLote').hidden = true;
  toast(`${alterados.length} cadastro(s) atualizados.`);
};

// ---------- Formulário ----------
const form = $('#formCadastro');
function proximaSenha() {
  const nums = registros.map(r => parseInt(String(r.senha).replace(/\D/g, ''), 10)).filter(n => !isNaN(n));
  return String(nums.length ? Math.max(...nums) + 1 : 1);
}
$('#btnProximaSenha').onclick = () => { form.senha.value = proximaSenha(); };
$('#btnLimpar').onclick = () => limparForm();

function limparForm() {
  form.reset();
  form.id.value = '';
  $('#tituloForm').textContent = 'Novo cadastro';
  $('#avisoForm').textContent = '';
  form.querySelectorAll('.duvida').forEach(el => el.classList.remove('duvida'));
  $('#caixaConferido').hidden = true;
  form.conferido.checked = false;
  form.senha.value = proximaSenha();
  // num mutirão, cidade e data costumam se repetir: já vêm preenchidas com as do último cadastro
  form.cidade.value = localStorage.getItem('ultimaCidade') || '';
  form.data.value = localStorage.getItem('ultimaData') || '';
}

function editar(r) {
  limparForm();
  form.id.value = r.id;
  for (const c of CAMPOS) if (form[c.key]) form[c.key].value = r[c.key] || '';
  if (temDuvida(r)) {
    r.duvidas.forEach(k => form[k] && form[k].classList.add('duvida'));
    $('#caixaConferido').hidden = false;
    $('#avisoForm').textContent = 'Campos em amarelo: leitura com dúvida. ' + (r.observacoes || '');
  }
  $('#tituloForm').textContent = `Editando: ${r.animal || ''} (senha ${r.senha || ''})`;
  irPara('form');
}

form.addEventListener('submit', async e => {
  e.preventDefault();
  const id = form.id.value ? Number(form.id.value) : undefined;
  const reg = id ? { ...registros.find(r => r.id === id) } : { origem: 'Cadastro manual', criadoEm: new Date().toISOString() };
  for (const c of CAMPOS) if (form[c.key]) reg[c.key] = limpar(form[c.key].value);
  reg.microchip = reg.microchip.replace(/\s/g, '');
  reg.atualizadoEm = new Date().toISOString();
  if (form.conferido.checked) delete reg.duvidas;
  else if (id && temDuvida(reg)) {   // campo em amarelo que foi corrigido deixa de ser dúvida
    const antigo = registros.find(r => r.id === id);
    reg.duvidas = reg.duvidas.filter(k => (reg[k] || '') === (antigo[k] || ''));
    if (!reg.duvidas.length) delete reg.duvidas;
  }

  const avisos = [];
  const mesmoChip = reg.microchip && registros.find(r => r.microchip === reg.microchip && r.id !== id);
  if (mesmoChip) avisos.push(`O microchip ${reg.microchip} já está no cadastro de "${mesmoChip.animal}" (senha ${mesmoChip.senha}).`);
  const mesmaSenha = registros.find(r => norm(r.senha) === norm(reg.senha) && r.id !== id);
  if (mesmaSenha) avisos.push(`A senha ${reg.senha} já é usada por "${mesmaSenha.animal}" (${mesmaSenha.responsavel}).`);
  if (chipSuspeito(reg.microchip)) avisos.push('O microchip não tem 15 dígitos.');
  if (avisos.length && !confirm(avisos.join('\n') + '\n\nSalvar mesmo assim?')) return;

  if (!id) {
    if (reg.cidade) localStorage.setItem('ultimaCidade', reg.cidade);
    if (reg.data) localStorage.setItem('ultimaData', reg.data);
  }
  await DB.salvar(reg);
  await recarregar();
  toast(id ? 'Cadastro atualizado.' : `Cadastro salvo: ${reg.animal}.`);
  limparForm();
  if (id) irPara('lista');
  else form.responsavel.focus();
});

// ---------- Importação ----------
let livro = null, nomeArquivo = '', linhasAba = [], mapa = {};

const zona = document.querySelector('.arquivo');
['dragover', 'dragenter'].forEach(ev => zona.addEventListener(ev, e => { e.preventDefault(); zona.classList.add('arrastando'); }));
['dragleave', 'drop'].forEach(ev => zona.addEventListener(ev, () => zona.classList.remove('arrastando')));
zona.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files[0]) lerArquivo(e.dataTransfer.files[0]); });
$('#arquivo').addEventListener('change', e => { if (e.target.files[0]) lerArquivo(e.target.files[0]); e.target.value = ''; });

async function lerArquivo(arq) {
  try {
    const buf = await arq.arrayBuffer();
    livro = XLSX.read(buf, { type: 'array', cellDates: true });
    nomeArquivo = arq.name;
    const sel = $('#selAba');
    sel.replaceChildren(...livro.SheetNames.map(n => new Option(n, n)));
    // escolhe a aba com mais colunas reconhecidas
    let melhor = livro.SheetNames[0], melhorPts = -1;
    for (const n of livro.SheetNames) {
      const { pontos } = acharCabecalho(linhasDe(n));
      if (pontos > melhorPts) { melhor = n; melhorPts = pontos; }
    }
    sel.value = melhor;
    $('#previa').hidden = false;
    carregarAba(true);
  } catch (err) {
    console.error(err);
    alert('Não foi possível ler a planilha: ' + err.message);
  }
}

function linhasDe(nomeAba) {
  return XLSX.utils.sheet_to_json(livro.Sheets[nomeAba], { header: 1, raw: true, defval: '', blankrows: true, range: 0 });
}

function detectarCampo(titulo) {
  const t = norm(titulo);
  if (!t) return null;
  for (const c of CAMPOS) if (c.busca.some(re => re.test(t))) return c.key;
  return null;
}

function acharCabecalho(linhas) {
  let melhor = { linha: 0, pontos: 0 };
  for (let i = 0; i < Math.min(30, linhas.length); i++) {
    const achados = new Set(linhas[i].map(detectarCampo).filter(k => PRINCIPAIS.includes(k)));
    if (achados.size > melhor.pontos) melhor = { linha: i, pontos: achados.size };
  }
  return melhor;
}

$('#selAba').addEventListener('change', () => carregarAba(true));
$('#linhaCab').addEventListener('change', () => carregarAba(false));

function carregarAba(detectar) {
  linhasAba = linhasDe($('#selAba').value);
  if (detectar) $('#linhaCab').value = acharCabecalho(linhasAba).linha + 1;
  const cab = cabecalho();
  mapa = {};
  cab.forEach((t, i) => {
    const k = detectarCampo(t);
    if (k && mapa[k] === undefined) mapa[k] = i;
  });
  renderMapa(cab);
  renderPrevia();
}

function cabecalho() {
  const i = Math.max(0, (Number($('#linhaCab').value) || 1) - 1);
  const largura = Math.max(0, ...linhasAba.map(l => l.length));
  const cab = linhasAba[i] || [];
  return Array.from({ length: largura }, (_, c) => limpar(cab[c]) || `Coluna ${XLSX.utils.encode_col(c)}`);
}

function renderMapa(cab) {
  const box = $('#mapa');
  box.replaceChildren(...CAMPOS.slice().sort((a, b) => ordemCampo(a.key) - ordemCampo(b.key)).map(c => {
    const lab = document.createElement('label');
    lab.textContent = c.label + (PRINCIPAIS.includes(c.key) ? ' *' : '');
    const sel = document.createElement('select');
    sel.append(new Option('— não importar —', ''), ...cab.map((t, i) => new Option(t, i)));
    sel.value = mapa[c.key] ?? '';
    sel.onchange = () => {
      if (sel.value === '') delete mapa[c.key]; else mapa[c.key] = Number(sel.value);
      renderPrevia();
    };
    lab.appendChild(sel);
    return lab;
  }));
}
const ordemCampo = k => { const i = ORDEM_EXPORT.indexOf(k); return i < 0 ? 99 : i; };

function valorCelula(v, campo) {
  if (v instanceof Date) {
    const d = new Date(v.getTime() + 12 * 3600e3); // evita cair no dia anterior por causa do fuso
    return campo === 'data'
      ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      : d.toLocaleDateString('pt-BR');
  }
  if (typeof v === 'number') {
    // números grandes (microchip) sem notação científica
    return Number.isInteger(v) ? v.toFixed(0) : String(v);
  }
  return campo === 'data' ? dataISO(v) : limpar(v);
}

function linhasMapeadas() {
  const ini = (Number($('#linhaCab').value) || 1);
  const saida = [];
  for (let i = ini; i < linhasAba.length; i++) {
    const l = linhasAba[i];
    const reg = {};
    for (const [k, col] of Object.entries(mapa)) reg[k] = valorCelula(l[col], k);
    if (reg.microchip) reg.microchip = reg.microchip.replace(/\s/g, '');
    if ('duvidas' in reg) {
      const d = lerDuvidas(reg.duvidas);
      if (d.length) reg.duvidas = d; else delete reg.duvidas;
    }
    if (PRINCIPAIS.every(k => !reg[k])) continue;      // linha vazia
    if (detectarCampo(reg.senha) === 'senha' && detectarCampo(reg.animal) === 'animal') continue; // cabeçalho repetido
    saida.push(reg);
  }
  return saida;
}

function renderPrevia() {
  const linhas = linhasMapeadas();
  const cols = ORDEM_EXPORT.filter(k => mapa[k] !== undefined);
  const thead = $('#tabPrevia thead'), tbody = $('#tabPrevia tbody');
  const trh = document.createElement('tr');
  cols.forEach(k => { const th = document.createElement('th'); th.textContent = ROTULO[k]; trh.appendChild(th); });
  thead.replaceChildren(trh);
  tbody.replaceChildren(...linhas.slice(0, 10).map(r => {
    const tr = document.createElement('tr');
    cols.forEach(k => {
      const td = document.createElement('td');
      td.textContent = k === 'duvidas' ? rotulosDuvida(r) : k === 'data' ? dataBR(r.data) : (r[k] || '');
      if (duvidaEm(r, k)) td.className = 'duvida';
      tr.appendChild(td);
    });
    return tr;
  }));
  const faltam = PRINCIPAIS.filter(k => mapa[k] === undefined).map(k => ROTULO[k]);
  $('#avisoImport').textContent =
    `${linhas.length} linhas com dados nesta aba.` +
    (faltam.length ? `\nColunas não encontradas: ${faltam.join(', ')} — escolha acima se existirem com outro nome.` : '');
}

$('#btnImportar').addEventListener('click', async () => {
  const linhas = linhasMapeadas();
  if (!linhas.length) { alert('Nenhuma linha com dados para importar.'); return; }
  const agora = new Date().toISOString();
  const origem = `${nomeArquivo} (${new Date().toLocaleDateString('pt-BR')})`;

  // Mesmo animal = mesmo microchip; sem microchip, mesma senha + mesmo nome do animal.
  const chave = r => r.microchip ? 'chip:' + r.microchip : 'sa:' + norm(r.senha) + '|' + norm(r.animal);
  const existentes = new Map(registros.map(r => [chave(r), r]));
  const lote = new Map();
  let novos = 0, atualizados = 0;
  for (const l of linhas) {
    const k = chave(l);
    const base = lote.get(k) || existentes.get(k);
    if (base) {
      const merged = { ...base };
      for (const [c, v] of Object.entries(l)) if (v) merged[c] = v;
      merged.origem = origem; merged.atualizadoEm = agora;
      if (!lote.has(k)) atualizados++;
      lote.set(k, merged);
    } else {
      lote.set(k, { ...l, origem, criadoEm: agora, atualizadoEm: agora });
      novos++;
    }
  }
  const regs = [...lote.values()];
  await DB.salvarVarios(regs);
  await recarregar();
  const msg = `Importação concluída: ${novos} novos, ${atualizados} atualizados.`;
  $('#avisoImport').textContent = msg;
  toast(msg);
  if ($('#autoExportar').checked) {
    const salvos = registros.filter(r => r.origem === origem);
    exportarXlsx(salvos, 'ficha-organizada-' + nomeArquivo.replace(/\.[^.]+$/, ''));
  }
});

// ---------- Exportação ----------
function paraLinhas(lista) {
  return lista.slice().sort((a, b) => compara(a.senha, b.senha)).map(r =>
    Object.fromEntries(ORDEM_EXPORT.map(k => [ROTULO[k], k === 'duvidas' ? rotulosDuvida(r) : k === 'data' ? dataBR(r.data) : (r[k] || '')])));
}

function exportarXlsx(lista, nome) {
  if (!lista.length) { alert('Não há cadastros para exportar.'); return; }
  const wb = XLSX.utils.book_new();
  const folha = (dados) => {
    const ws = XLSX.utils.json_to_sheet(dados, { header: ORDEM_EXPORT.map(k => ROTULO[k]) });
    ws['!cols'] = ORDEM_EXPORT.map(k => ({ wch: { senha: 8, microchip: 18, responsavel: 32, animal: 22, cpf: 16, data: 12, cidade: 16, observacoes: 60, duvidas: 28, origem: 30 }[k] || 14 }));
    ws['!autofilter'] = { ref: ws['!ref'] };
    return ws;
  };
  XLSX.utils.book_append_sheet(wb, folha(paraLinhas(lista)), 'Cadastros');

  const contagem = new Map();
  lista.forEach(r => r.microchip && contagem.set(r.microchip, (contagem.get(r.microchip) || 0) + 1));
  const pendencias = lista.filter(r => !r.microchip || chipSuspeito(r.microchip) || contagem.get(r.microchip) > 1
    || !r.senha || !r.responsavel || !r.animal || temDuvida(r));
  if (pendencias.length) XLSX.utils.book_append_sheet(wb, folha(paraLinhas(pendencias)), 'Pendências');

  XLSX.writeFile(wb, `${nome}-${dataArquivo()}.xlsx`);
}

function exportarCsv(lista, nome) {
  if (!lista.length) { alert('Não há cadastros para exportar.'); return; }
  const ws = XLSX.utils.json_to_sheet(paraLinhas(lista));
  const csv = XLSX.utils.sheet_to_csv(ws, { FS: ';' });
  baixar(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${nome}-${dataArquivo()}.csv`);
}

function baixar(blob, nome) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const dataArquivo = () => new Date().toISOString().slice(0, 10);

$('#btnExportarFiltro').onclick = () => exportarXlsx(filtrados(), 'ficha-controle-filtro');
$('#btnExpXlsx').onclick = () => exportarXlsx(registros, 'ficha-controle');
$('#btnExpCsv').onclick = () => exportarCsv(registros, 'ficha-controle');

// ---------- Backup ----------
$('#btnBackup').onclick = () => {
  baixar(new Blob([JSON.stringify({ versao: 1, geradoEm: new Date().toISOString(), registros }, null, 1)],
    { type: 'application/json' }), `backup-ficha-castracao-${dataArquivo()}.json`);
};
$('#arqBackup').addEventListener('change', async e => {
  const arq = e.target.files[0]; e.target.value = '';
  if (!arq) return;
  try {
    const dados = JSON.parse(await arq.text());
    const lista = Array.isArray(dados) ? dados : dados.registros;
    if (!Array.isArray(lista)) throw new Error('arquivo não é um backup válido');
    if (!confirm(`Restaurar ${lista.length} cadastros? Os dados atuais (${registros.length}) serão substituídos.`)) return;
    await DB.limparTudo();
    await DB.salvarVarios(lista);
    await recarregar();
    toast('Backup restaurado.');
  } catch (err) {
    alert('Não foi possível restaurar: ' + err.message);
  }
});
$('#btnApagarTudo').onclick = async () => {
  if (!registros.length) return;
  if (!confirm(`Apagar TODOS os ${registros.length} cadastros? Faça um backup antes.`)) return;
  if (prompt('Para confirmar, digite APAGAR') !== 'APAGAR') return;
  await DB.limparTudo(); await recarregar(); toast('Todos os dados foram apagados.');
};

// ---------- Início ----------
DB.abrir().then(recarregar).catch(err => {
  alert('Não foi possível abrir o banco local do navegador: ' + err.message);
});
