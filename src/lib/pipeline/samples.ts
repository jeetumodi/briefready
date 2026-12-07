export interface SyntheticSample {
  id: string;
  label: string;
  channelTag: string;
  text: string;
}

export const SYNTHETIC_SAMPLES: readonly SyntheticSample[] = [
  {
    id: "vague-website-dm",
    label: "Vague Website DM",
    channelTag: "Direct Message",
    text: "Hey! Build a modern website quickly for our neighborhood bakery. Make it clean, simple, and intuitive so customers order faster. Budget and pages TBD — let us know when you can start ASAP!",
  },
  {
    id: "half-specified-app-email",
    label: "Half-Specified App Email",
    channelTag: "Client Email",
    text: `Hi team,

We need a 5-screen onboarding web portal for our B2B dental clinics before June 15, 2027. Our approved budget is $4,500 USD and final deliverables will be signed off by Dr. Meera Nair (Operations Lead).

The signup flow should feel seamless and intuitive with fast loading on all devices. Please handle Stripe billing and EHR sync if possible, and make the interface better than our current portal.

Thanks,
Rohan`,
  },
  {
    id: "messy-redesign-thread",
    label: "Messy Redesign Thread",
    channelTag: "Slack Export",
    text: `Forwarded from #marketing-redesign:
- Priya (Marketing): "Can we refresh the SaaS landing page, pricing table, and 3 case-study templates? Copy is half-written in Notion — we'll share final text later."
- Arjun (Founder): "Needs to look more modern and sleek than Acme.io, ideally launched within 3 weeks."
- Priya: "Also add blog search, dark mode, analytics, etc. Budget around $2,500 if possible, never want slow pages again."`,
  },
] as const;
