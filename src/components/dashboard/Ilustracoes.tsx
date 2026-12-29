// Ilustrações leves (SVG próprio) dos cards do Meu Desempenho.

const ROXO = "#6515DD";
const LILAS = "#efe6fd";
const OURO = "#F6C344";
const OURO_ESCURO = "#E0A82E";
const VERDE = "#3EC7A6";

function Pilha({ x, n }: { x: number; n: number }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <g key={i}>
          <ellipse cx={x} cy={118 - i * 9} rx="16" ry="5" fill={OURO_ESCURO} />
          <rect x={x - 16} y={110 - i * 9} width="32" height="8" fill={OURO} />
          <ellipse cx={x} cy={110 - i * 9} rx="16" ry="5" fill={OURO} stroke={OURO_ESCURO} strokeWidth="1" />
        </g>
      ))}
    </g>
  );
}

/** Moedas empilhadas com uma plantinha brotando. */
export function IlustracaoEconomia() {
  return (
    <svg width="200" height="140" viewBox="0 0 200 140" fill="none" aria-hidden>
      <ellipse cx="110" cy="80" rx="88" ry="52" fill={LILAS} />
      <Pilha x={70} n={3} />
      <Pilha x={112} n={5} />
      <Pilha x={154} n={4} />
      <path d="M112 66c0-14 0-22 0-30" stroke={VERDE} strokeWidth="3" strokeLinecap="round" />
      <path d="M112 46c-12-2-18-10-18-18 10 0 18 6 18 18z" fill={VERDE} />
      <path d="M112 40c10-2 16-10 16-18-10 0-16 6-16 18z" fill="#2FA98B" />
      <circle cx="40" cy="40" r="8" fill={OURO} stroke={OURO_ESCURO} />
      <circle cx="176" cy="30" r="3" fill={ROXO} />
      <circle cx="30" cy="96" r="3" fill={ROXO} opacity=".5" />
    </svg>
  );
}

/** Gráfico de barras subindo com uma seta. */
export function IlustracaoBalanco() {
  return (
    <svg width="200" height="140" viewBox="0 0 200 140" fill="none" aria-hidden>
      <ellipse cx="105" cy="78" rx="88" ry="52" fill={LILAS} />
      <rect x="44" y="84" width="20" height="36" rx="3" fill={ROXO} opacity=".35" />
      <rect x="74" y="66" width="20" height="54" rx="3" fill={ROXO} opacity=".55" />
      <rect x="104" y="72" width="20" height="48" rx="3" fill={ROXO} opacity=".35" />
      <rect x="134" y="44" width="20" height="76" rx="3" fill={ROXO} />
      <path d="M40 70l34-20 30 10 46-34" stroke={VERDE} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M138 24h14v14" stroke={VERDE} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M36 120h132" stroke="#c9c2e6" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Calendário com um alfinete (contas fixas). */
export function IlustracaoFixas() {
  return (
    <svg width="200" height="140" viewBox="0 0 200 140" fill="none" aria-hidden>
      <ellipse cx="105" cy="78" rx="88" ry="52" fill={LILAS} />
      <rect x="56" y="34" width="96" height="86" rx="10" fill="#fff" stroke="#d9cff5" strokeWidth="2" />
      <rect x="56" y="34" width="96" height="22" rx="10" fill={ROXO} />
      <rect x="56" y="46" width="96" height="10" fill={ROXO} />
      {[0, 1, 2].map((l) =>
        [0, 1, 2, 3].map((c) => (
          <rect key={`${l}${c}`} x={66 + c * 21} y={64 + l * 17} width="13" height="10" rx="2" fill={l === 1 && c === 2 ? OURO : "#e7e1f8"} />
        )),
      )}
      <circle cx="152" cy="108" r="16" fill={VERDE} />
      <path d="M145 108l5 5 9-10" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Rosca de categorias com uma lupa. */
export function IlustracaoCategorias() {
  return (
    <svg width="200" height="140" viewBox="0 0 200 140" fill="none" aria-hidden>
      <ellipse cx="105" cy="78" rx="88" ry="52" fill={LILAS} />
      <g transform="translate(92 76)">
        <circle r="36" fill="none" stroke={ROXO} strokeWidth="16" strokeDasharray="100 226" />
        <circle r="36" fill="none" stroke={OURO} strokeWidth="16" strokeDasharray="60 226" strokeDashoffset="-100" />
        <circle r="36" fill="none" stroke={VERDE} strokeWidth="16" strokeDasharray="40 226" strokeDashoffset="-160" />
        <circle r="36" fill="none" stroke="#F44336" strokeWidth="16" strokeDasharray="26 226" strokeDashoffset="-200" />
      </g>
      <circle cx="148" cy="52" r="16" fill="#fff" stroke="#1d1d4f" strokeWidth="4" />
      <path d="M160 64l14 14" stroke="#1d1d4f" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
