// Ícone do app: quadrado roxo com "GL" (sem bordas arredondadas: o iPhone/Android já arredondam).
export function DesenhoIcone({ tamanho }: { tamanho: number }) {
  return (
    <div
      style={{
        width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center",
        background: "#6515DD", color: "white", fontSize: tamanho * 0.42, fontWeight: 900, letterSpacing: -tamanho * 0.01,
        fontFamily: "sans-serif",
      }}
    >
      GL
    </div>
  );
}
