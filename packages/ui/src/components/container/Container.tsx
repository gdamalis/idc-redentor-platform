import type { HTMLProps } from "react";

import { cn } from "../../cn";

const sizeMap = {
  sm: "max-w-3xl", // 768px - centered text
  md: "max-w-5xl", // 1024px - callout text
  default: "max-w-6xl", // 1152px - standard sections
} as const;

export interface ContainerProps extends Omit<
  HTMLProps<HTMLDivElement>,
  "size"
> {
  readonly size?: keyof typeof sizeMap;
}

export const Container = ({
  className,
  size = "default",
  ...props
}: ContainerProps) => {
  return (
    <div className={cn("mx-auto px-4", sizeMap[size], className)} {...props} />
  );
};
