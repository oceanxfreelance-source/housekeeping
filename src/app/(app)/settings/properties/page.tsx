import type { Metadata } from "next";
import Link from "next/link";
import { requireProfile, getProperties } from "@/lib/auth";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PreferencesForm } from "@/components/settings/forms";

export const metadata: Metadata = { title: "Property preferences" };

export default async function PropertyPrefs() {
  const [profile, props] = await Promise.all([requireProfile(), getProperties()]);
  return (
    <>
      <Card>
        <CardHeader title="Property preferences" description="Defaults that apply across your properties" />
        <CardBody><PreferencesForm profile={profile} properties={props} /></CardBody>
      </Card>
      <Card>
        <CardHeader title="Per-property settings" description="Timezone, check-in and check-out times are set on each property" />
        <ul className="divide-y divide-navy-50">
          {props.map((p) => (
            <li key={p.id} className="flex items-center justify-between px-5 py-3 text-sm">
              <span><span className="font-medium">{p.name}</span><span className="block text-xs text-navy-500">{p.timezone} · in {p.checkin_time.slice(0, 5)} · out {p.checkout_time.slice(0, 5)}</span></span>
              <Link href={`/properties/${p.id}/edit`} className="font-medium text-ocean-700 hover:underline">Edit</Link>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
