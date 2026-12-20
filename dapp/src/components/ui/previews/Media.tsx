import { Avatar } from "..";
import { Row, Section } from "./Section";

const svgDataUri = (markup: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`;

const LIGHT_LOGO = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="#f0f0ee"/></svg>',
);
const DARK_LOGO = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect x="12" y="12" width="40" height="40" rx="8" fill="#1a1128"/></svg>',
);
const COLOR_LOGO = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><polygon points="32,8 56,52 8,52" fill="#6600a5"/><circle cx="32" cy="38" r="10" fill="#ffc23d"/></svg>',
);
const OPAQUE_LOGO = svgDataUri(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ffffff"/><circle cx="32" cy="32" r="18" fill="#1a1128"/></svg>',
);

const Item = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <figure className="flex flex-col items-center gap-2">
    {children}
    <figcaption className="text-small text-ink-muted">{label}</figcaption>
  </figure>
);

export function Media() {
  return (
    <Section title="Logos and avatars">
      <Row>
        <Item label="Light transparent">
          <Avatar src={LIGHT_LOGO} alt="Light transparent logo" size="md" />
        </Item>
        <Item label="Dark transparent">
          <Avatar src={DARK_LOGO} alt="Dark transparent logo" size="md" />
        </Item>
        <Item label="Color transparent">
          <Avatar src={COLOR_LOGO} alt="Color transparent logo" size="md" />
        </Item>
        <Item label="Opaque">
          <Avatar src={OPAQUE_LOGO} alt="Opaque logo" size="md" />
        </Item>
        <Item label="Loading">
          <Avatar loading size="md" />
        </Item>
        <Item label="Member light">
          <Avatar
            kind="member"
            src={LIGHT_LOGO}
            alt="Light transparent member avatar"
            size="member-hero"
          />
        </Item>
        <Item label="Member dark">
          <Avatar
            kind="member"
            src={DARK_LOGO}
            alt="Dark transparent member avatar"
            size="member-hero"
          />
        </Item>
        <Item label="Monogram">
          <Avatar kind="member" fallback="Ada" size="member-hero" />
        </Item>
      </Row>
    </Section>
  );
}
