import { clsx } from "clsx";

const toneClass = {
  green: "border-[#00a884]/40 bg-[#063b30] text-[#58f2c2]",
  gold: "border-[#f3c04e]/45 bg-[#3d3012] text-[#ffd46b]",
  red: "border-[#ff7b72]/45 bg-[#3a1d1d] text-[#ff9c96]",
  gray: "border-[#3b4a51] bg-[#202c33] text-[#c5cfd4]",
  blue: "border-[#53bdeb]/40 bg-[#153344] text-[#9cdcfe]",
  clay: "border-[#f2994a]/45 bg-[#3d2516] text-[#ffb070]"
};

export function StatusPill({
  children,
  tone = "gray"
}: {
  children: React.ReactNode;
  tone?: keyof typeof toneClass;
}) {
  return (
    <span className={clsx("inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium", toneClass[tone])}>
      {children}
    </span>
  );
}
