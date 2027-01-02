import Svg, { Path } from "react-native-svg";

const paths = {
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z M6 11v1a6 6 0 0 0 12 0v-1 M12 18v3 M8 21h8",
  folder: "M3 6h6l2 2h10v11H3z M3 11h18",
  share: "M8.5 10.7l7-4 M8.5 13.3l7 4 M6 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z M18 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z M18 16a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z",
  trash: "M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 11v6 M14 11v6",
  play: "M7 4l13 8-13 8z",
  stop: "M6 6h12v12H6z",
  record: "M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16z",
  copy: "M9 8h11v13H9z M15 8V3H4v13h5",
  pc: "M3 4h18v12H3z M9 20h6 M12 16v4",
  text: "M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5",
  ai: "M10 4l1.8 5.2L17 11l-5.2 1.8L10 18l-1.8-5.2L3 11l5.2-1.8z M18 14v6 M15 17h6",
  heart: "M12 20L3.5 11.5V7L7 4h2l3 3 3-3h2l3.5 3v4.5z",
  lock: "M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4 M12 15v2",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 1 0 0-13z M15.5 15.5L21 21",
  close: "M6 6l12 12 M18 6L6 18",
  back: "M14 5l-7 7 7 7 M7 12h13",
  redo: "M20 12a8 8 0 1 1-2.5-5.8 M20 3v5h-5",
  check: "M4 12.5l5.5 5.5L20 6.5",
  info: "M7.5 2.5h9l5 5v9l-5 5h-9l-5-5v-9z M12 6.8v.6 M9.8 10.8H12v6 M9.3 17h5.4",
  pencil: "M4 20l1.2-5L16 4.2l3.8 3.8L9 18.8z M13.4 6.8l3.8 3.8",
  textAdd: "M12 21H5V3h14v9 M8 8h8 M8 12h4 M18 15v7 M14.5 18.5h7",
  selectAll: "M8 3h13v13H8z M11 9.5l2.7 2.7L18 7.5 M4 8v12h12",
  checked: "M4 4h16v16H4z M7.5 12.2l3.2 3.2 6-6.6",
  unchecked: "M4 4h16v16H4z",
  warning: "M12 3l10 18H2z M12 10v5 M12 17.6v.4",
};

export type IconName = keyof typeof paths;

export function Icon({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={paths[name]} stroke={color} strokeWidth={1.8} strokeLinecap="square" fill={name === "record" ? color : "none"} />
    </Svg>
  );
}
