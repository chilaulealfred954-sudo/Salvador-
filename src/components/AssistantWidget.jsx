import { useEffect, useRef, useState } from 'react';
import { MessageCircle, X, Send, ExternalLink } from 'lucide-react';
import { WHATSAPP_SUPPORT_URL, SUPPORT_PHONE_DISPLAY } from './SupportButton.jsx';

const QUICK_TOPICS = [
  'Como criar servidor?',
  'Como meter ZIP?',
  'Qual comando universal?',
  'Porque bot tá lento?',
  'Como renovar aluguer?',
];

function getMozReply(input, firstName) {
  const name = firstName || 'mano';
  const q = String(input || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (/^(oi|ola|bom dia|boa tarde|boa noite|ey|epa|salve|hello|hi)\b/.test(q.trim())) {
    return `E aí ${name}! Tudo fixe? Diz lá o que estás a precisar no servidor que eu ajudo já.`;
  }
  if (/criar|novo servidor|create|comecar|comeca/.test(q)) {
    return `${name}, é fácil: vai no botão azul "Criar Servidor", escolhe o nome, tipo (Node.js, Python ou Minecraft) e a RAM. Em segundos já fica pronto com pasta auth/ guardada!`;
  }
  if (/zip|extrair|upload|enviar pasta|pasta/.test(q)) {
    return `Vai na aba Ficheiros e carrega em "Upload ZIP", ${name}. Ele envia com barra de progresso, extrai sozinho, tira ficheiros de dentro da subpasta para a raiz, apaga o ZIP e não mexe na tua sessão auth!`;
  }
  if (/start\.js|universal|comando|arranque|instalar|dependencia|npm/.test(q)) {
    return `Usa o comando universal "node start.js", ${name}! Na primeira vez ele instala as dependências sozinho e liga qualquer bot. Depois salta o install e arranca logo rapidinho.`;
  }
  if (/lento|demora|ping|lag|devagar|travar|atraso/.test(q)) {
    return `${name}, o teu bot aqui já corre em processo separado quente 24/24 sem instalar tudo de novo. Confere o ping real ali em cima da Consola — se ainda achares lento, reinicia o bot ou verifica se o código do bot tem alguma chamada pesada.`;
  }
  if (/renov|alug|pagar|dias|moeda|suspens|expir|acabou|plano|preco/.test(q)) {
    return `Para renovar o aluguer ou adicionar mais dias e RAM, manda mensagem direto ao dono no WhatsApp ${SUPPORT_PHONE_DISPLAY}. Ele aprova e aumenta os dias logo na hora, ${name}!`;
  }
  if (/suporte|dono|whatsapp|ajuda|falar|numero|contacto|contato|864562241/.test(q)) {
    return `Clica no botão verde Suporte aqui em baixo ou chama no WhatsApp: ${SUPPORT_PHONE_DISPLAY}, ${name}. O dono responde direto!`;
  }
  if (/sessao|qr|auth|apagar|perder|reiniciar/.test(q)) {
    return `Fica tranquilo ${name}, reiniciar ou sair do site não apaga nada. A pasta auth/ e os teus ficheiros ficam guardados no disco para não pedir QR outra vez.`;
  }
  if (/obrigad|valeu|fixe|top|boas|ta bom|tchau|ate logo/.test(q)) {
    return `Sempre às ordens, ${name}! Qualquer cena chama aqui ou no Suporte ${SUPPORT_PHONE_DISPLAY}.`;
  }

  return `Vou chamar o dono, ${name} — carrega em Suporte ali em baixo (${SUPPORT_PHONE_DISPLAY}) que ele resolve já.`;
}

export default function AssistantWidget({ userName }) {
  const firstName = String(userName || 'mano').trim().split(/\s+/)[0] || 'mano';
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState(() => [
    {
      id: 'welcome',
      from: 'bot',
      text: `Olá ${firstName}! Sou o assistente da PORTAL MOZ HOST. Qual é a boa? Posso ajudar com servidor, ZIP, comando node start.js ou aluguer.`,
    },
  ]);
  const endRef = useRef(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  const sendText = (rawText) => {
    const clean = String(rawText || '').trim();
    if (!clean) return;
    const reply = getMozReply(clean, firstName);
    setMessages((prev) => [
      ...prev,
      { id: `u_${Date.now()}`, from: 'user', text: clean },
      { id: `b_${Date.now() + 1}`, from: 'bot', text: reply },
    ]);
    setDraft('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendText(draft);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Abrir Assistente"
        className="fixed bottom-5 right-20 sm:right-36 z-40 inline-flex items-center gap-2 rounded-full bg-[#2563EB] hover:bg-blue-700 text-white px-4 py-3 shadow-lg shadow-black/40 font-semibold text-sm transition-transform hover:scale-105 cursor-pointer"
      >
        <MessageCircle className="w-5 h-5 shrink-0" />
        <span className="hidden sm:inline">Assistente</span>
      </button>

      {open && (
        <div className="fixed bottom-20 right-4 sm:right-5 z-50 w-[calc(100vw-2rem)] max-w-sm rounded-2xl bg-[#111827] border border-[#374151] shadow-2xl overflow-hidden flex flex-col max-h-[72vh]">
          <div className="px-4 py-3 bg-[#1F2937] border-b border-[#374151] flex items-center justify-between gap-2">
            <div>
              <p className="font-display font-bold text-sm text-white">Assistente PORTAL MOZ HOST</p>
              <p className="text-[11px] text-[#22C55E]">Responde na hora</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-lg text-[#C7CEE6] hover:text-white hover:bg-white/10 cursor-pointer"
              aria-label="Fechar assistente"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.from === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                    m.from === 'user'
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-[#2A3446] text-white border border-[#374151]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto">
            {QUICK_TOPICS.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => sendText(topic)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-[#1F2937] border border-[#374151] text-[11px] text-[#C7CEE6] hover:text-white hover:border-[#2563EB] cursor-pointer"
              >
                {topic}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="p-3 border-t border-[#374151] flex items-center gap-2 bg-[#111827]">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={`Pergunta algo, ${firstName}...`}
              className="flex-1 px-3 py-2 rounded-lg bg-[#1F2937] border border-[#374151] text-xs text-white focus:outline-none focus:border-[#2563EB]"
            />
            <button
              type="submit"
              aria-label="Enviar mensagem"
              className="p-2 rounded-lg bg-[#2563EB] hover:bg-blue-700 text-white cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          <a
            href={WHATSAPP_SUPPORT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 bg-[#0A0A0A] text-[11px] text-[#22C55E] hover:underline flex items-center justify-center gap-1.5"
          >
            <span>Falar com o dono no WhatsApp ({SUPPORT_PHONE_DISPLAY})</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      )}
    </>
  );
}
