# Feature Parity Checklist

Version 1 data contract shared by `malimo-app/src/entries.ts` and
`malimo-web/lib/entries.ts`.

| Feature | Status | Notes |
| --- | --- | --- |
| Guest mode without registration | mobile-only | Guests use AsyncStorage on one device. The website requires a cloud account; guest data stays local until the user confirms migration in the app. |
| Guest warning and confirmation | mobile-only | Shown before entering guest mode; guest storage does not exist on the web. |
| Entry screen: Google, phone OTP, guest | mobile | Mobile shows all three. Web shows Google and phone OTP. |
| Google OAuth | mobile, web | Native: `WebBrowser.openAuthSessionAsync` + `expo-linking` (`malimo://auth-callback`). Web: `@supabase/ssr` + `/auth/callback`. Not yet tested against a live project. |
| Phone OTP through SMS.ir hook | mobile, web | Both call Supabase Auth `signInWithOtp` / `verifyOtp`. Hook needs SMS.ir panel confirmation before enabling. |
| Account linking (Google + phone) | mobile | «حساب کاربری» modal in the app menu. Web shows account label and logout; web linking can be added later. No automatic account merge anywhere. |
| Guest-to-cloud migration | mobile | Confirmation, cloud-overlap choices, verification, retry, guest data cleared only after verified upload. |
| Daily entry form, all fields | mobile, web | Same fields, labels, validation and tomans-safe integers. Mobile uses the Jalali picker; web uses Jalali text input (`۱۴۰۵/۱۰/۱۱`). |
| Daily table and past days | mobile, web | Both list stored days with details; web also has period grouping. |
| Period grouping (week, month, year) | mobile, web | Same grouping logic and Jalali labels. |
| Summary cards and totals | mobile, web | Same net and income formulas. |
| Trend chart (day, week, month, year) | mobile, web | Same buckets. Web uses palette colors only. |
| Seven-range reports | mobile, web | Mobile makes a PDF with expo-print and shares/prints it. Web prints the selected range or saves it as PDF from the browser print dialog. |
| Realtime sync between sessions | mobile, web | Realtime subscription on `entries` + authoritative refetch; resume/foreground reconciliation. |
| Offline state for registered users | mobile, web | Clear offline banner; save and delete blocked; never falls back to guest. |
| Logout clears in-memory financial data | mobile, web | Mobile unmounts the data screen and signs out; web cookies are cleared by sign-out. |
| Admin dashboard | web-only | Needs a server-side service-role key; a dashboard on mobile is not appropriate. Account metadata, suspend/reactivate/delete, audit log, lifecycle/SMS status. Never shows financial details. |
| Inactivity warning and deletion job | web-only (Supabase Edge Function) | Disabled (dry-run) until explicitly approved. |
| PDF file sharing and device print sheet | mobile-only | The web equivalent uses the browser print dialog; native PDF creation and sharing APIs do not exist in a browser. |
| Native secure session storage | mobile-only | Expo SecureStore on mobile; web uses httpOnly cookies managed by `@supabase/ssr`. |

"mobile, web" entries mean both clients implement the same rules; live
end-to-end tests still need a Supabase project and provider accounts.
