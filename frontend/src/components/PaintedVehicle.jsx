import { paintMask, paintSheen } from "../config/paintCatalog";

/**
 * A vehicle photo shown in one paint color. The layer lines up with the photo only in a
 * 3:2 box, so keep this element at that shape.
 */
export default function PaintedVehicle({ photo, layer, hex, alt, className = "", onLoad, onError, loading }) {
  const painted = Boolean(hex && layer);
  const sheen = painted ? paintSheen(hex) : 0;

  return (
    <div className={`relative isolate aspect-[3/2] overflow-hidden bg-black ${className}`} data-testid="painted-vehicle">
      <img
        src={photo}
        alt={alt}
        loading={loading}
        onLoad={onLoad}
        onError={onError}
        className="absolute inset-0 h-full w-full object-contain"
        draggable="false"
      />
      {painted && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundColor: hex,
            backgroundImage: `url(${layer})`,
            backgroundSize: "100% 100%",
            backgroundBlendMode: "multiply",
            ...paintMask(layer),
          }}
          data-testid="paint-layer"
          data-paint={hex}
        />
      )}
      {sheen >= 0.01 && (
        <img
          src={layer}
          alt=""
          aria-hidden="true"
          loading={loading}
          className="pointer-events-none absolute inset-0 h-full w-full"
          style={{ mixBlendMode: "screen", opacity: sheen }}
          draggable="false"
        />
      )}
    </div>
  );
}
