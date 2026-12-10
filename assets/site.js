/* Maxwel Ads — lógica compartilhada do site
   - Origem do lead (UTMs, guardada por 30 dias)
   - Eventos do Meta Pixel (Contact, AbriuOrcamento, IniciouFormulario, Lead)
   - Formulário de orçamento: envia o lead para o Ascend e abre o WhatsApp */
(function () {
  const WHATSAPP = '5599982348772';
  // O lead vai para um fluxo do Typebot só de recebimento, que avisa por e-mail e
  // repassa ao Ascend pelo servidor (a chave do Ascend não fica no site).
  const LEAD_URL = 'https://typebot.co/api/v1/typebots/lead-site-maxwel-ads/startChat';

  const track = (ev, custom) => { try { if (window.fbq) custom ? fbq('trackCustom', ev) : fbq('track', ev); } catch (e) {} };
  const wa = t => 'https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(t);

  /* ---------- Origem (UTMs) ---------- */
  const CHAVES = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  const params = new URLSearchParams(location.search);
  let utm = {};
  try { utm = JSON.parse(localStorage.getItem('mx_utm') || '{}'); if (Date.now() - (utm._t || 0) > 30 * 864e5) utm = {}; } catch (e) {}
  if (CHAVES.some(k => params.get(k))) {
    utm = { _t: Date.now() };
    CHAVES.forEach(k => { if (params.get(k)) utm[k] = params.get(k); });
    try { localStorage.setItem('mx_utm', JSON.stringify(utm)); } catch (e) {}
  }
  function origem() {
    const s = (utm.utm_source || '').toLowerCase(), m = (utm.utm_medium || '').toLowerCase();
    const c = utm.utm_campaign || '', a = utm.utm_content || '';
    let base;
    if (!s && !m) base = 'Direto (sem UTM)';
    else if (m === 'bio') base = 'Instagram - link da bio';
    else if (m === 'stories') base = 'Instagram - stories';
    else if (s === 'indicacao') base = 'Link de indicação';
    else if (['trafego', 'paid', 'cpc', 'ads'].includes(m) || ['meta', 'facebook', 'fb', 'ig'].includes(s)) base = 'Tráfego pago (Meta Ads)';
    else base = [s, m].filter(Boolean).join(' / ');
    const extra = [c && ('campanha: ' + c), a && ('anúncio: ' + a)].filter(Boolean).join(', ');
    const pagina = location.pathname.replace(/\/+$/, '') || '/';
    return base + (extra ? ' — ' + extra : '') + ' · página ' + pagina;
  }
  window.MX = { utm, origem, wa, track };

  /* ---------- Botões de WhatsApp: Contact ---------- */
  document.querySelectorAll('[data-wpp]').forEach(el => {
    el.href = wa(el.dataset.msg || 'Olá, Maxwel! Vim pelo seu site e quero saber mais sobre anúncios para o meu negócio.');
    el.target = '_blank'; el.rel = 'noopener';
    el.addEventListener('click', () => track('Contact'));
  });

  /* ---------- Botões "Pedir orçamento": AbriuOrcamento só no clique ---------- */
  document.querySelectorAll('[data-orcamento]').forEach(el => {
    el.addEventListener('click', () => track('AbriuOrcamento', true));
  });

  /* ---------- Formulário ---------- */
  const so = v => v.replace(/\D/g, '');
  const mascFone = v => { const d = so(v).replace(/^55(?=\d{10,11}$)/, '').slice(0, 11); return d.length > 10 ? d.replace(/(\d{2})(\d{5})(\d{0,4})/, '($1) $2-$3') : d.replace(/(\d{2})(\d{0,4})(\d{0,4})/, (m, a, b, c) => '(' + a + (b ? ') ' + b : '') + (c ? '-' + c : '')); };

  document.querySelectorAll('form[data-form-lead]').forEach(form => {
    const btn = form.querySelector('button[type=submit]');
    const card = form.closest('.card-form');
    let iniciou = false;

    form.addEventListener('focusin', () => { if (!iniciou) { iniciou = true; track('IniciouFormulario', true); } });
    form.querySelectorAll('input[name=whatsapp]').forEach(i => i.addEventListener('input', () => { i.value = mascFone(i.value); }));
    form.querySelectorAll('.campo').forEach(c => c.addEventListener('input', () => c.classList.remove('erro')));
    form.querySelectorAll('select').forEach(s => s.addEventListener('change', () => s.closest('.campo').classList.remove('erro')));

    form.addEventListener('submit', async e => {
      e.preventDefault();
      let ok = true;
      form.querySelectorAll('[required]').forEach(el => {
        let valido = !!el.value.trim();
        if (valido && el.name === 'whatsapp') valido = so(el.value).length >= 10;
        el.closest('.campo').classList.toggle('erro', !valido);
        if (!valido) ok = false;
      });
      if (!ok) { form.querySelector('.campo.erro')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }

      const d = Object.fromEntries(new FormData(form));
      const fone = '+55' + so(d.whatsapp).replace(/^55(?=\d{10,11}$)/, '');
      const segmento = d.segmento || form.dataset.segmento || '';
      const indicacao = (d.indicacao || '').trim() ? 'Sim — ' + d.indicacao.trim() : 'Não informou';

      btn.disabled = true; btn.classList.add('carregando');
      const lead = {
        nome: d.nome || '', whatsapp: fone, negocio: d.negocio || '', segmento, cidade: d.cidade || '',
        ja_anuncia: d.anuncia || '', objetivo: d.objetivo || '', verba: d.verba || '',
        detalhes: 'Formulário do site (' + (form.dataset.pagina || location.pathname) + ')',
        origem: origem(), indicacao
      };
      let salvo = false;
      try {
        const r = await fetch(LEAD_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefilledVariables: lead }) });
        salvo = r.ok;
      } catch (err) {}

      track('Lead');

      const linhas = ['Olá, Maxwel! Quero um orçamento.', '', '*Nome:* ' + lead.nome, '*' + (form.dataset.rotuloNegocio || 'Negócio') + ':* ' + lead.negocio];
      if (segmento && !form.dataset.segmento) linhas.push('*Segmento:* ' + segmento);
      linhas.push('*Cidade:* ' + lead.cidade);
      if (lead.verba) linhas.push('*Verba de R$ 30/dia:* ' + lead.verba);
      if ((d.indicacao || '').trim()) linhas.push('*Indicação:* ' + d.indicacao.trim());
      const link = wa(linhas.join('\n'));

      form.hidden = true;
      const okBox = card.querySelector('.ok');
      okBox.querySelector('a').href = link;
      okBox.style.display = 'block';
      if (!salvo) card.querySelector('.falha').style.display = 'block';
      setTimeout(() => { location.href = link; }, 1400);
    });
  });
})();
