export const cities: Record<string, string> = {
  Toronto:
    "Compare downtown condos, west-end semis and east-end houses. Look at TTC connections, waterfront trails and access to the ravines.",
  Mississauga:
    "Compare condos near Square One with houses around Port Credit. Check MiWay and Lakeshore West GO access.",
  Brampton:
    "Explore townhouses and detached homes near Gage Park or Mount Pleasant and compare Kitchener GO connections.",
  Vaughan:
    "Compare Vaughan Metropolitan Centre condos near Line 1 with houses near Maple and the trails of the Humber.",
  Markham:
    "From Unionville townhouses to Markham Centre condos, explore Main Street, Toogood Pond and Stouffville GO connections.",
  "Richmond Hill":
    "Compare houses near Lake Wilcox and condos along Yonge Street. Check Viva service and Richmond Hill GO schedules.",
  Oakville:
    "Compare Old Oakville houses and Uptown Core townhomes. Explore the harbour, Sixteen Mile Creek and GO stations.",
  Burlington:
    "Look at waterfront condos or houses near the escarpment. Visit Spencer Smith Park and compare Lakeshore West GO stations.",
  Milton:
    "Explore newer townhouses and established detached streets. Compare Milton GO access and visits to the escarpment.",
  Pickering:
    "Compare waterfront townhouses with condos near Pickering GO. Explore Frenchman’s Bay and local trails.",
  Ajax: "Explore detached homes and townhouses near the waterfront trail. Compare Durham Region Transit and Ajax GO.",
  Whitby:
    "Compare Brooklin houses with townhomes closer to Whitby GO. Explore the marina and waterfront paths.",
  Oshawa:
    "Explore older houses near downtown and newer townhouses in the north. Check Oshawa GO and access to Lakeview Park.",
  Barrie:
    "Compare waterfront condos with homes around the south end. Visit Kempenfelt Bay and check the Barrie GO schedule.",
};
export const types = [
  "Detached",
  "Semi-detached",
  "Condo",
  "Apartment",
  "Townhouse",
  "Bungalow",
  "Commercial",
  "Land",
];
export const roles = [
  "Super Admin",
  "Brokerage Admin",
  "Manager",
  "Agent",
  "Marketing Manager",
  "Buyer",
  "Seller",
  "Landlord",
  "Tenant",
];
export const stages = [
  "New Lead",
  "Contacted",
  "Qualified",
  "Consultation Scheduled",
  "Property Shortlisted",
  "Showing Scheduled",
  "Offer Submitted",
  "Negotiation",
  "Under Contract",
  "Closed Won",
  "Closed Lost",
  "Inactive",
  "Nurturing",
];
export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
export const money = (n: number | string) =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: 0,
  }).format(+n);
export const sections = [
  "Featured properties",
  "Just listed",
  "Luxury homes",
  "Explore by category",
  "Communities",
  "Map",
  "Open houses",
  "Pre-construction",
  "Our services",
  "Why Harbour",
  "Home valuation",
  "Our agents",
  "Mortgage calculator",
  "Market insights",
  "Testimonials",
  "Journal",
  "FAQs",
  "Newsletter",
  "Consultation",
];
export const photos = (n: number) => "/photos/" + n + ".webp";
export const access = (role: string) => ({
  admin: roles.slice(0, 2).includes(role),
  manager: roles.slice(0, 3).includes(role),
  crm: roles.slice(0, 4).includes(role),
  marketing: [roles[0], roles[1], roles[4]].includes(role),
  staff: roles.slice(0, 5).includes(role),
});
