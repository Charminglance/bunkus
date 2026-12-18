# HostelOS interface refresh

The sign-in screen already establishes the identity with its blue gradient and HostelOS mark. Inside the app, most surfaces have the same white background and the same visual weight. The dashboard needs a clearer starting point and quicker ways to act.

## References

- Apple gives the page one focal point at a time. Use that idea for a compact dashboard header with the greeting, date and useful account context. [MacBook Air](https://www.apple.com/macbook-air/)
- Linear gives navigation, work items and status different visual weight. Bring that separation to the sidebar, dashboard shortcuts and operational metrics. [Linear](https://linear.app/homepage)
- Geist uses neutral surfaces for structure and reserves stronger color for states and actions. Use navy and teal for HostelOS, with amber for work that needs attention. [Geist colors](https://vercel.com/geist/colors)
- Stripe puts real workflows in the foreground. Use room assignments, fees and attendance as the visual content of the dashboard. [Stripe](https://stripe.com/)

## First design pass

1. Carry the sign-in palette into one dashboard header. Give the rest of the app a warm neutral canvas, white panels, and a quieter active navigation state.
2. Make student shortcuts keyboard-operable and keep the profile requirement in the normal request flows. Give staff metrics a consistent layout with distinct tones for different states.
3. Use brief feedback on buttons, links and navigation. Keep entrance motion short, avoid infinite decorative motion, and honor reduced-motion preferences. Use CSS transforms and opacity for movement. [Animation performance](https://web.dev/articles/animations-guide) · [Reduced motion](https://web.dev/learn/css/transitions#accessibility_considerations)
4. Load the existing fee and attendance charts only on dashboards that show them. Keep the sign-in route lightweight and compare gzip sizes using the Vite build manifest.
5. Verify desktop and mobile layouts, keyboard navigation, reduced motion, the student profile gate, and staff dashboard interactions before deployment.

## Verification

Cold-load estimates sum the gzipped JavaScript and CSS in each route's Vite dependency graph. They exclude API responses, fonts and images.

| Route | Before | After |
| --- | ---: | ---: |
| Sign-in | 98.1 KiB | 99.5 KiB |
| Student dashboard | 219.3 KiB | 108.5 KiB |
| Staff dashboard with charts | 219.3 KiB | 221.9 KiB |

Browser checks used synthetic student and staff data. They covered the sign-in gradient, 320px and 390px mobile layouts, desktop dashboards, reduced motion, keyboard navigation, the profile requirement, refresh, and charts loading only when needed.

## Follow-up design

Keep the blue palette on sign-in and animate the illustrated campus just once on arrival. The scene settles in under five seconds, and reduced-motion mode shows it still. [WCAG guidance on moving content](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)

### Operational workspaces

- Give staff an overview they can act on. Keep room availability and attendance visible together, link pending work to its queue, and show one recent-activity area even when the day is quiet.
- Group navigation by purpose and give each area its own accent within a common palette. Rooms use occupancy meters, notices use a reading layout, finance uses a ledger, and attendance and requests use task-specific controls. [Linear views](https://linear.app/docs/views) · [Geist tables](https://vercel.com/geist/table)
- Make status, focus, loading and empty results visible at the point of interaction. Preserve table column alignment when there are records and show a compact message when there are none. [Carbon tables](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) · [Carbon empty states](https://www.carbondesignsystem.com/building-blocks/core/patterns/empty-states)
