import { HomeLayout } from "fumadocs-ui/layouts/home";
import { Link } from "react-router";
import { baseOptions } from "@/lib/layout";
import { PACKAGE } from "@/lib/site";

const PITCH = `${PACKAGE} puts a calm card above a chat composer, for the action the person is typing.`;

export function meta() {
  return [{ title: PACKAGE }, { name: "description", content: PITCH }];
}

export default function Home() {
  return (
    <HomeLayout {...baseOptions()}>
      <div className="p-4 flex flex-col items-center justify-center text-center flex-1">
        <h1 className="text-xl font-bold mb-2">{PACKAGE}</h1>
        <p className="text-fd-muted-foreground mb-4">{PITCH}</p>
        <Link className="text-sm bg-fd-primary text-fd-primary-foreground rounded-full font-medium px-4 py-2.5" to="/docs">
          Get started
        </Link>
      </div>
    </HomeLayout>
  );
}
