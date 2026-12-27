import Svg, { Path } from "react-native-svg";
import { logoShapes, logoSize } from "./logoShapes.ts";

export function Logo({ width }: { width: number }) {
  return (
    <Svg width={width} height={(width * logoSize.height) / logoSize.width} viewBox={`0 0 ${logoSize.width} ${logoSize.height}`}>
      {logoShapes.map((shape) => (
        <Path key={shape.d} d={shape.d} fill={shape.fill ?? "none"} stroke={shape.stroke} strokeWidth={shape.width} />
      ))}
    </Svg>
  );
}
