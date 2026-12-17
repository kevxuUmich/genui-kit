import type { CSSProperties, ReactElement } from "react";

type Bar = { w?: string; tall?: boolean; dim?: boolean; fold?: boolean };

const width = (w: string | undefined): CSSProperties | undefined => (w === undefined ? undefined : { width: w });

function B({ w, tall, dim, fold }: Bar): ReactElement {
  return <i className={["b", tall ? "l" : "", dim ? "dim" : "", fold ? "t" : ""].filter(Boolean).join(" ")} style={width(w)} />;
}

function Row({ w, fold, icon = "sq" }: { w: string; fold?: boolean; icon?: "sq" | "ci" }): ReactElement {
  return (
    <span className="ln">
      <i className={icon === "ci" ? "ci sm" : "sq"} />
      <B w={w} fold={fold ?? true} />
    </span>
  );
}

export function ChatRail(): ReactElement {
  return (
    <nav className="wf rail" aria-hidden="true">
      <span className="ln"><i className="sq lg" /><B w="88px" tall fold /></span>
      <i className="ob t" style={{ height: 34 }} />
      <span className="col">
        <Row w="62%" />
        <Row w="48%" />
        <Row w="56%" />
      </span>
      <span className="col t">
        <B w="34%" dim />
        {["82%", "66%", "74%", "58%", "78%", "52%", "70%"].map((w) => <B key={w} w={w} />)}
      </span>
      <span className="ln end"><i className="ci" /><B w="56%" fold /></span>
    </nav>
  );
}

export function HomeRail(): ReactElement {
  return (
    <nav className="wf rail" aria-hidden="true">
      <span className="ln"><i className="sq lg" /><B w="76px" tall fold /></span>
      <span className="col">
        {["58%", "44%", "50%", "46%", "54%", "40%"].map((w) => <Row key={w} w={w} />)}
      </span>
      <span className="col t">
        <B w="30%" dim />
        {["58%", "46%", "52%"].map((w) => <Row key={w} w={w} icon="ci" />)}
      </span>
      <span className="col t">
        <B w="34%" dim />
        {["76%", "62%", "70%"].map((w) => <B key={w} w={w} />)}
      </span>
      <span className="ln end"><i className="ci" /><B w="52%" fold /></span>
    </nav>
  );
}

export function TopBar(): ReactElement {
  return (
    <div className="wf topbar" aria-hidden="true">
      <B w="132px" tall />
      <span className="ln"><i className="sq md" /><i className="sq md" /></span>
    </div>
  );
}

export function History(): ReactElement {
  return (
    <div className="wf history" aria-hidden="true">
      <span className="mu"><i style={{ width: "44%" }} /></span>
      <span className="ma"><B /><B w="94%" /><B w="88%" /><B w="46%" /></span>
      <span className="mu"><i style={{ width: "30%" }} /></span>
      <span className="ma"><B /><B w="91%" /><B w="60%" /></span>
    </div>
  );
}

export function Reply(): ReactElement {
  return (
    <li className="wf ma" aria-hidden="true">
      <B w="94%" />
      <B w="66%" />
    </li>
  );
}

export function Tools({ count }: { count: number }): ReactElement {
  return (
    <span className="wf tools" aria-hidden="true">
      {Array.from({ length: count }, (_, index) => <i key={index} className="sq md" />)}
    </span>
  );
}

export function PanelIdle(): ReactElement {
  return (
    <div className="wf pv-idle" aria-hidden="true">
      <span className="ln"><B w="34%" tall /><i className="sq md push" /></span>
      <span className="ob doc">
        <B w="54%" tall />
        <B />
        <B w="92%" />
        <B w="84%" />
        <B w="40%" />
        <i className="blk" />
        <B w="88%" />
        <B w="70%" />
      </span>
    </div>
  );
}

export function Greeting(): ReactElement {
  return (
    <div className="wf greet" aria-hidden="true">
      <i className="b hello" style={{ width: "54%" }} />
      <B w="32%" />
    </div>
  );
}

export function Today(): ReactElement {
  return (
    <div className="wf ob today" aria-hidden="true">
      <B w="30%" tall />
      <B />
      <B w="84%" />
      <B w="62%" />
    </div>
  );
}

const ACTIVITY = "1011010110111010110011101101101011010111011011010110".split("");

export function AgentSide(): ReactElement {
  return (
    <aside className="wf side" aria-hidden="true">
      <span className="ln"><i className="ci lg" /><span className="col grow"><B w="62%" tall /><B w="40%" /></span></span>
      <span className="tools">{Array.from({ length: 5 }, (_, index) => <i key={index} />)}</span>
      <span className="act">{ACTIVITY.map((on, index) => <i key={index} className={on === "1" ? "" : "x"} />)}</span>
      <span className="col"><B w="36%" dim /><Row w="66%" fold={false} /><Row w="52%" fold={false} /><Row w="60%" fold={false} /></span>
      <span className="col"><B w="30%" dim /><Row w="58%" fold={false} /><Row w="46%" fold={false} /></span>
    </aside>
  );
}
