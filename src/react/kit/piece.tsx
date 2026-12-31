import type { ReactElement } from "react";
import type { JsonValue, KitDesign, PieceTool } from "../../core";
import { countItems } from "../drawing/fill";
import { LOCKED, type Shape } from "../drawing/page";
import { usePiece, type Piece, type PieceDrawer } from "../use-piece";
import { usePieceFrame } from "../use-piece-frame";
import { ItemRows } from "./items";
import type { KitPartProps } from "./part";

const MOST_ITEMS = 1000;

type FrameProps = Omit<Piece, "html"> & { html: string; shape: Shape; value: JsonValue | undefined };

function Frame(props: FrameProps): ReactElement {
  return <iframe ref={usePieceFrame(props)} className="genui-piece" title={props.shape.piece.label} sandbox={LOCKED} />;
}

export function DrawnPiece({ drawer, design: { look: { font }, colors }, tool: { name: tool, app }, ...props }: KitPartProps & { drawer: PieceDrawer; design: KitDesign; tool: PieceTool }): ReactElement {
  const { name, field: { label, items = {} }, value } = props;
  const { dark, ground, text, quiet, line, accent } = colors;
  const piece = { name, label, items };
  const look = { dark, ground, text, quiet, line, accent };
  const count = countItems(value, items);
  const fits = count > 0 && count <= MOST_ITEMS;
  const { html, ...result } = usePiece(drawer, { tool: { name: tool, app }, piece, look }, fits);
  if (html === null || !fits) return <ItemRows {...props} />;
  return (
    <div className="genui-field">
      <span className="genui-label">{label}</span>
      <Frame {...result} html={html} shape={{ piece, look, font }} value={value} />
    </div>
  );
}
