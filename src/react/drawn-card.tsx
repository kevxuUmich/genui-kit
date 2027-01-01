import type { ReactElement } from "react";
import { kitDesign, type JsonObject, type JsonValue, type KitLook, type KitPart } from "../core";
import { choicesOf, propertiesOf } from "../core/drawing";
import { KitCard } from "./kit/card";
import type { PartView } from "./kit/part";
import type { Drawn } from "./use-drawn-card";

export type DrawnCardProps = {
  card: Drawn;
  title: string;
  onChange: (patch: JsonObject) => void;
  className?: string;
  look?: Partial<KitLook>;
  parts?: Partial<Record<KitPart, PartView>>;
};

export function DrawnCard({ card: { status, answer, spec, tool, values, drawer }, title, onChange, className, look, parts }: DrawnCardProps): ReactElement | null {
  if (status === "drawing" || status === "unavailable") return null;
  const edit = (field: string, value: JsonValue) => {
    const choice = spec.fields[field]?.kind === "choice" ? choicesOf(propertiesOf(tool.schema)[field]).find(({ id }) => id === value) : undefined;
    onChange({ [field]: choice ? choice.value : value });
  };
  return <KitCard design={kitDesign(spec, answer ?? {}, look)} spec={spec} values={values} title={title} className={className} views={parts} drawer={drawer} onChange={edit} refreshing={status === "refreshing"} />;
}
