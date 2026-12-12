import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Button,
  LOGO,
  Notice,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@idcr/ui";
import type { AvatarSize, BadgeVariant, NoticeVariant } from "@idcr/ui";
import { Group } from "../frame";

const BADGE_VARIANTS = [
  "active",
  "occasional",
  "inactive",
  "gold",
  "info",
  "warning",
  "success",
  "review",
  "destructive",
  "neutral",
] as const satisfies readonly BadgeVariant[];

const NOTICE_VARIANTS = [
  "info",
  "warning",
  "error",
  "success",
] as const satisfies readonly NoticeVariant[];

const AVATAR_SIZES = [
  "sm",
  "md",
  "lg",
] as const satisfies readonly AvatarSize[];

export function CardSection() {
  return (
    <Card className="max-w-md">
      <CardHeader>
        <CardTitle>Sunday gathering</CardTitle>
        <CardDescription>Every Sunday at 11:00.</CardDescription>
      </CardHeader>
      <CardContent>
        <p className="text-sm">All are welcome, no registration needed.</p>
      </CardContent>
      <CardFooter>
        <Button size="sm">Get directions</Button>
      </CardFooter>
    </Card>
  );
}

export function TableSection() {
  return (
    <>
      <Group label="With rows">
        <Table>
          <TableCaption>Upcoming events</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>Day</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell>Sunday gathering</TableCell>
              <TableCell>Sunday</TableCell>
            </TableRow>
            <TableRow>
              <TableCell>Bible study</TableCell>
              <TableCell>Wednesday</TableCell>
            </TableRow>
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>Total</TableCell>
              <TableCell>2</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </Group>
      <Group label="Empty body">
        <Table>
          <TableCaption>No events scheduled</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>Day</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell
                colSpan={2}
                className="text-center text-muted-foreground"
              >
                Nothing to show yet.
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </Group>
    </>
  );
}

export function NoticeSection() {
  return (
    <div className="grid gap-3">
      {NOTICE_VARIANTS.map((variant) => (
        <Notice
          key={variant}
          variant={variant}
          title={`${variant} notice`}
          actions={
            <Button size="sm" variant="outline">
              Action
            </Button>
          }
        >
          A short message explaining what happened.
        </Notice>
      ))}
    </div>
  );
}

export function BadgeSection() {
  return (
    <>
      <Group label="Variants">
        {BADGE_VARIANTS.map((variant) => (
          <Badge key={variant} variant={variant}>
            {variant}
          </Badge>
        ))}
      </Group>
      <Group label="With a dot">
        {BADGE_VARIANTS.map((variant) => (
          <Badge key={variant} variant={variant} dot>
            {variant}
          </Badge>
        ))}
      </Group>
    </>
  );
}

export function AvatarSection() {
  return (
    <>
      <Group label="Image">
        {AVATAR_SIZES.map((size) => (
          <Avatar key={size} size={size}>
            <AvatarImage src={LOGO.default100} alt={`Logo avatar, ${size}`} />
            <AvatarFallback>IR</AvatarFallback>
          </Avatar>
        ))}
      </Group>
      <Group label="Fallback">
        {AVATAR_SIZES.map((size) => (
          <Avatar key={size} size={size}>
            <AvatarFallback>IR</AvatarFallback>
          </Avatar>
        ))}
      </Group>
    </>
  );
}
