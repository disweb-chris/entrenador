// Logo de Ferrex (manual de marca 1.0, versión Principal): F en brasa y
// ERREX en hueso, en curvas. Va inline para que se vea sin esperar la red y
// sin parpadeo al abrir la app.
const BRASA = "#FF5A1F";
const HUESO = "#F2F0EB";

const F_PATH = "M0 0H283L230 64H0ZM0 80H230V156H0ZM0 172H114V276H0Z";
const R_PATH = "M0 13H110Q153 13 153 58V121Q153 149 119 159L164 261H98L59 171V261H0ZM59 64V112H88Q94 112 94 106V70Q94 64 88 64Z";

// Wordmark completo. `height` manda; el ancho sale de la proporción 1091:276.
export function Wordmark({ height = 18, title = "Ferrex", style }) {
  return (
    <svg viewBox="0 0 1091 276" height={height} width={(height * 1091) / 276}
      role="img" aria-label={title} style={{ display: "block", flexShrink: 0, ...style }}>
      <path fill={BRASA} d={F_PATH} />
      <g fill={HUESO} fillRule="evenodd">
        <path d="M244 67L300 0H418V64H315V103H409V156H315V204H418V267H244Z" />
        <path transform="translate(433)" d={R_PATH} />
        <path transform="translate(603)" d={R_PATH} />
        <path d="M774 13H902V64H832V103H892V156H832V212H902V261H774ZM910 13H975L1001 74L1025 13H1091L1034 134L1091 261H1023L1000 195L974 261H908L965 134Z" />
      </g>
    </svg>
  );
}

// La F sola, para espacios chicos.
export function Mark({ size = 24, title = "Ferrex", style }) {
  return (
    <svg viewBox="0 0 283 276" width={size} height={(size * 276) / 283}
      role="img" aria-label={title} style={{ display: "block", ...style }}>
      <path fill={BRASA} d={F_PATH} />
    </svg>
  );
}
