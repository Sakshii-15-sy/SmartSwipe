import Link from "next/link";
import { Logo } from "@/components/Logo";
import ExampleStack from "@/components/ExampleStack";

export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
}) {
  return (
    <div className="grid flex-1 lg:grid-cols-2">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <Link href="/" aria-label="SmartSwipe home" className="self-start">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <h1 className="text-3xl font-extrabold">{title}</h1>
          <p className="mb-7 mt-1.5 text-mute">{subtitle}</p>
          {children}
          <p className="mt-7 text-center text-sm text-mute">{footer}</p>
        </div>
      </div>

      <div className="hidden items-center justify-center bg-cobalt-tint lg:flex">
        <ExampleStack />
      </div>
    </div>
  );
}
