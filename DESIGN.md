---
name: NUS Forum — Campus Commons
description: A navy navigation shell, pale canvas, and bordered discussion surfaces for the NUS student forum.
colors:
  navy: "#081857"
  ink: "#0c153b"
  canvas: "#eaf0f7"
  paper: "#ffffff"
  muted: "#465674"
  border: "#8b9cba"
  line: "#c1ccdd"
  orange: "#c65000"
  orange-hover: "#a64300"
  orange-tint: "#fff3e8"
  nav-hover: "#1b306b"
  error: "#b33335"
typography:
  display:
    fontFamily: '"Public Sans", "Segoe UI", sans-serif'
    fontSize: "2.75rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.035em"
  headline:
    fontFamily: '"Public Sans", "Segoe UI", sans-serif'
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  title:
    fontFamily: '"Public Sans", "Segoe UI", sans-serif'
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  body:
    fontFamily: '"Public Sans", "Segoe UI", sans-serif'
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  body-secondary:
    fontFamily: '"Public Sans", "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: '"Public Sans", "Segoe UI", sans-serif'
    fontSize: "1rem"
    fontWeight: 600
    letterSpacing: "0em"
  breadcrumb:
    fontFamily: '"Public Sans", "Segoe UI", sans-serif'
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.25
rounded:
  control: "6px"
  surface: "8px"
spacing:
  compact: "8px"
  field: "16px"
  feed: "18px"
  inset-small: "20px"
  inset: "24px"
  content-desktop: "40px"
components:
  button-action:
    backgroundColor: "{colors.orange}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "6px 18px"
    height: "44px"
  button-action-hover:
    backgroundColor: "{colors.orange-hover}"
  button-text:
    textColor: "{colors.navy}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "6px 18px"
    height: "44px"
  input-search:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    height: "48px"
  discussion-entry:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.surface}"
    width: "100%"
  navigation-link:
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "10px 16px"
  navigation-link-active:
    backgroundColor: "{colors.orange}"
  navigation-breadcrumb:
    textColor: "{colors.navy}"
    typography: "{typography.breadcrumb}"
  vote-selected:
    backgroundColor: "{colors.orange-tint}"
    textColor: "{colors.orange}"
    rounded: "{rounded.control}"
---

# Design System: NUS Forum — Campus Commons

## Overview

**Creative North Star: "Campus Commons"**

The implemented interface uses a solid navy navigation rail beside a cool, pale reading canvas. White, thinly bordered entries organize topics, posts, and comments. Bold Public Sans titles establish the discussion hierarchy; orange identifies the current navigation item, contribution actions, and selected votes.

The system is practical and text focused. Its repeated structure carries author context, dates, discussion content, and controls without a separate illustration layer. “Campus Commons” describes the approved visual direction; the product name remains NUS Forum.

**Key Characteristics:**

- Dark navigation beside a pale reading canvas.
- Flat white discussion entries with visible blue-gray borders.
- Public Sans throughout, with bold titles and sentence-case controls.
- Orange actions and selection states.
- A compact navigation header on narrow screens.

## Colors

Deep navy and orange sit against cool neutral surfaces. The frontmatter owns exact palette values.

### Primary

- **Campus Navy** (`navy`): navigation shell, linked discussion titles, text controls, input caret, and ordinary links. It is MUI's primary color.
- **Navigation Hover** (`nav-hover`): inactive navigation and session-control hover background.

### Secondary

- **Action Orange** (`orange`): contribution buttons, active navigation, selected votes, and the global keyboard focus ring. It is MUI's secondary color.
- **Pressed Orange** (`orange-hover`): orange button and active-navigation hover treatment.
- **Orange Wash** (`orange-tint`): selected-vote surface.

### Neutral

- **Reading Canvas** (`canvas`): application background.
- **White Paper** (`paper`): entries, fields, dialogs, and authentication panels; inverse text on dark or orange fills.
- **Discussion Ink** (`ink`): body text and page headings.
- **Muted Slate** (`muted`): context, author/date metadata, placeholder text, and field labels.
- **Entry Border** (`border`): card and field outlines.
- **Divider Line** (`line`): footer separators, tab rules, and quieter state-container boundaries.

The error palette uses `error` for MUI error feedback. Success and warning retain theme-specific semantic colors; they are not general decorative accents.

**The Action and Location Rule.** Orange marks contribution, current location, or an active vote; navy anchors the shell and ordinary links.

## Typography

**Display Font:** Public Sans, with Segoe UI and sans-serif fallbacks.
**Body Font:** the same Public Sans stack.

Public Sans is self-hosted as variable WOFF2 files for Latin and Latin Extended. The accompanying font license is OFL. The implementation uses no distinct display or mono family.

### Hierarchy

- **Display:** the theme's h1 role, used for page titles. At widths below 900px, page titles become 36px; below 600px they become 30px.
- **Headline:** the theme's h4 role. The welcome and authentication panel titles use a local 36px size, reduced to 30px below 600px.
- **Title:** the theme's h6 role, used for discussion titles. Post titles become 22px with a 1.35 line height below 600px. The h5 role is also defined at 1.75rem, weight 700, line height 1.3, and tracking -0.02em.
- **Body:** the main reading role. Comment bodies have a 75ch maximum; post bodies have a 100ch maximum and preserve entered line breaks.
- **Secondary Body:** dates in comments and supporting small copy.
- **Label:** sentence-case buttons. Sidebar labels are larger (22px, weight 600, line height 1.4), becoming 15px in the compact header. Post metadata uses 18px with a 24px line height, reduced to 14px below 600px. Post bodies reduce to 16px with a 1.6 line height at that breakpoint.

**The One Family Rule.** Keep headings, reading text, and controls in Public Sans; hierarchy comes from size, weight, and spacing.

## Layout

At widths of 900px and above, a fixed, full-height left rail is 218px wide. The main region clears it with a matching left margin. Its wide-desktop padding is 16px top, 32px right, 64px bottom, and 40px left. Below 1200px, horizontal main padding becomes 24px.

Below 900px, the rail becomes a sticky full-width navy header with the brand and session control on the first row and horizontal navigation on the second. The main region loses its left margin and uses 28px 24px 48px padding. Below 600px, that padding becomes 24px 16px 40px. The body has a 320px minimum width.

Page headings wrap and keep the contextual action beside the title when space permits. Discussion entries form a full-width vertical list with an 18px gap. The toolbar is limited to 968px: search expands, sort occupies 300px on wide screens and 220px below 1200px. Below 600px, the toolbar stacks with a 12px gap. A toolbar containing only sort uses a 220px basis.

Card content normally uses 24px insets, reduced to 20px below 600px. Footers align to the same insets, wrap when needed, and separate controls with a top rule. Authentication panels are centered in narrow containers, with 40px panel padding on desktop and 28px 24px below 600px.

## Elevation & Depth

The ordinary reading surface is flat. Cards explicitly have no shadow, buttons disable elevation, and Paper defaults to zero elevation. Navy, pale canvas, white surfaces, and thin borders supply depth. Dialogs and menus retain MUI's overlay behavior; their library-provided shadows are not a new custom elevation scale.

**The Bordered Surface Rule.** Reuse flat, bordered discussion entries rather than adding raised card shadows.

## Shapes

Surfaces and dialogs use gently rounded corners through the surface radius. Buttons, icon buttons, fields, alerts, and navigation use the smaller control radius. Discussion footers use straight separator lines. Empty states use dashed divider-colored borders, while ordinary entries use solid borders.

## Components

### Buttons

Contribution actions use orange fill, white text, sentence-case labels, and no shadow. The ordinary minimum height is 44px with 18px horizontal padding. Page actions increase the minimum height to 48px and label size to 18px. Navy outlined and navy text buttons provide secondary actions. Small discussion controls still preserve the 44px minimum height.

Orange actions darken on hover. Keyboard focus uses a 3px orange outline with a 3px offset; inside the navy sidebar, the outline becomes white with an inward offset. Disabled and pending controls retain MUI states. Preserve the visible pending labels and disabled behavior in forms.

### Cards / Containers

White entries fill the available width, carry a one-pixel entry-colored border, and use the surface radius. Topic entries expose their main content as an action area. Post entries use a linked title, author/date metadata, body, then a divided footer. Comments keep the same surface and footer language with author/date above the body.

Long content wraps within its container. Post and comment body text preserves line breaks. Ownership controls sit within the entry, separate from the title link.

### Inputs / Fields

White outlined fields use the control radius, entry-colored resting outline, muted labels/placeholders, and navy caret. Search includes a leading search icon and has a 48px minimum height. Sort is a matching outlined select with a muted “Sort:” prefix and a 48px minimum height. MUI supplies hover, focused, invalid, and disabled field treatments; preserve them alongside the global keyboard focus treatment.

### Navigation

The desktop rail uses white Public Sans labels on navy, a 32px bold text brand, six-pixel gaps between links, and the session control at the bottom. Active links use orange and expose the current page semantically. Inactive links use Navigation Hover on hover; active links use Pressed Orange. The compact header uses a 24px brand and smaller centered navigation labels. The skip link appears on keyboard focus and targets the main region.

Breadcrumbs and author links use navy. Post title links are unadorned at rest and underline on hover. Breadcrumbs wrap with the hierarchy intact. Their desktop role uses 22px type, weight 600, a 1.25 line height, and a 14px bottom margin. The current-page text uses Discussion Ink and inherits the breadcrumb size and line height. Below 600px, breadcrumbs use 14px type and a 16px bottom margin, retaining the same line height.

### Votes and Discussion Controls

Vote controls use arrow icons, tabular vote counts, and outlined or bordered controls. A selected vote exposes its pressed state and uses orange text/border over Orange Wash. Comment and post-count controls pair their count with a label and icon. Keep editing, deleting, and discussion navigation as separate controls.

### Dialogs and Feedback

Create dialogs have surface corners, 16px viewport margins, and a width of the viewport minus 32px, capped at MUI's small dialog size. Title/content/action spacing uses the shared inset rhythm. Forms focus the first field after entry and disable submission controls while pending.

Loading states use static skeletons inside white bordered surfaces. Empty states use a centered message and hint within a dashed bordered white surface. Errors use MUI alerts. Snackbars appear at the lower right. Reduced-motion preference disables animations, transitions, and smooth scrolling.

## Do's and Don'ts

### Do:

- **Do** preserve the navy shell, pale canvas, white entries, and orange action/selection relationship.
- **Do** use Public Sans and sentence-case controls throughout.
- **Do** keep the 218px desktop rail and switch to the compact header below 900px.
- **Do** keep title links, author context, voting, and comment controls legible within the bordered entry.
- **Do** preserve visible keyboard focus, pressed/current semantics, and reduced-motion behavior.

### Don't:

- **Don't** introduce lavender, mint, gradients, or floating create buttons into this approved visual direction.
- **Don't** replace flat discussion borders with raised card shadows.
- **Don't** turn metadata or ordinary links into competing orange call-to-action elements.
