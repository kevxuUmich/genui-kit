import type { ReactElement, ReactNode } from "react";
import { fieldsFromSchema, type Account, type JsonObject, type JsonValue } from "../core";

export type FieldPreviewPart = "name" | "account" | "rows" | "row" | "label" | "value" | "before";
export type FieldPreviewProps = {
  toolName: string;
  schema: JsonObject;
  args: JsonObject;
  before?: JsonObject;
  account?: Account | null;
  icon?: ReactNode;
  className?: string;
  classNames?: Partial<Record<FieldPreviewPart, string>>;
};

const text = (value: JsonValue | undefined): string => (typeof value === "string" ? value : JSON.stringify(value ?? null));

export function FieldPreview({ toolName, schema, args, before, account, icon, className, classNames = {} }: FieldPreviewProps): ReactElement {
  return (
    <section className={className} aria-label={toolName}>
      <p className={classNames.name}>
        {icon ? <span aria-hidden="true">{icon}</span> : null}
        {toolName}
      </p>
      {account ? <p className={classNames.account}>{account.label}</p> : null}
      <dl className={classNames.rows}>
        {fieldsFromSchema(schema, args, before).map((row) => (
          <div key={row.name} className={classNames.row}>
            <dt className={classNames.label}>{row.label}</dt>
            <dd className={classNames.value}>
              {"before" in row ? (
                <>
                  <del className={classNames.before}>{text(row.before)}</del> <ins>{text(row.value)}</ins>
                </>
              ) : (
                text(row.value)
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
