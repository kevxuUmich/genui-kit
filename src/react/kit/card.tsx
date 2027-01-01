import type { CSSProperties, ReactElement } from "react";
import type { DrawnSpec, JsonObject, JsonValue, KitDesign, KitPart } from "../../core";
import type { PieceDrawer } from "../use-piece";
import { Fact, Names, Picture, Title } from "./facts";
import { Box, Options, Writing } from "./inputs";
import { ItemRows, ItemTable } from "./items";
import type { KitPartProps, PartView } from "./part";
import { DrawnPiece } from "./piece";
import { Tabs } from "./tabs";

const VIEWS: Record<KitPart, PartView> = {
  title: (props) => (props.field.kind === "text" ? <Writing {...props} /> : <Title {...props} />),
  line: Writing,
  note: Writing,
  box: Box,
  tiles: Options,
  list: Options,
  segments: Options,
  subtitle: Fact,
  total: Fact,
  row: Fact,
  paragraph: Fact,
  banner: Picture,
  thumb: Picture,
  chips: Names,
  lines: Names,
  rows: ItemRows,
  table: ItemTable,
  drawn: ItemRows,
};

export type KitCardProps = {
  design: KitDesign;
  spec: DrawnSpec;
  values: JsonObject;
  title: string;
  className?: string | undefined;
  views?: Partial<Record<KitPart, PartView>> | undefined;
  drawer: PieceDrawer | null;
  refreshing: boolean;
  onChange: (field: string, value: JsonValue) => void;
};

function variables({ look, colors: { dark, ...colors } }: KitDesign): CSSProperties {
  const named = Object.entries(colors).map(([name, color]): [string, string] => [`--genui-${name.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`, color]);
  const sizes = { "--genui-font": look.font, "--genui-radius": `${String(look.radius)}px`, "--genui-gap": `${String(look.gap)}px`, "--genui-title-size": `${String(look.titleSize)}px`, "--genui-title-weight": String(look.titleWeight) };
  return { ...Object.fromEntries<string>(named), ...sizes, colorScheme: dark ? "dark" : "light" };
}

export function KitCard({ design, spec, values, title, className, views, drawer, onChange, refreshing }: KitCardProps): ReactElement {
  const { parts, look, layout: { banner, thumb, head, rows, tabs, tabsAfter } } = design;
  const draw = (name: string) => {
    const [field, part] = [spec.fields[name], parts[name]];
    if (!field || !part) return null;
    if (refreshing && !Object.hasOwn(values, name) && ["image", "fact", "list"].includes(field.kind)) return null;
    const View: (props: KitPartProps) => ReturnType<PartView> = views?.[part] ?? VIEWS[part];
    const props = { name, field, value: values[name], onChange: (value: JsonValue) => { onChange(name, value); } };
    const piece = part === "drawn" && drawer && !views?.drawn;
    return <div key={name} className="genui-part" data-part={part} data-field={name}>{piece ? <DrawnPiece {...props} drawer={drawer} design={design} tool={spec} /> : <View {...props} />}</div>;
  };
  const drawn = rows.map(({ fields, ruled }) => <div key={fields[0]} className="genui-row" data-ruled={ruled || undefined}>{fields.map(draw)}</div>);
  const opened = tabs.map(({ name, fields }) => ({ name, content: fields.length === 1 ? <div className="genui-alone">{fields.map(draw)}</div> : fields.map(draw) }));
  return (
    <section
      className={["genui-card", className].filter(Boolean).join(" ")}
      style={variables(design)}
      aria-label={title}
      aria-busy={refreshing || undefined}
      data-labels={look.labels}
      data-capitals={look.capitals || undefined}
      data-chosen={look.chosen}
      data-radios={look.radios || undefined}
      data-options={look.options}
      data-tabs={look.tabStyle}
    >
      {banner === null ? null : draw(banner)}
      {thumb === null && head.length === 0 ? null : (
        <div className="genui-head" data-thumb={thumb === null ? undefined : true}>
          {thumb === null ? null : draw(thumb)}
          {head.length === 0 ? null : <div className="genui-head-text">{head.map(draw)}</div>}
        </div>
      )}
      {drawn.slice(0, tabsAfter)}
      {tabs.length === 0 ? null : <Tabs label={title} tabs={opened} />}
      {drawn.slice(tabsAfter)}
    </section>
  );
}
