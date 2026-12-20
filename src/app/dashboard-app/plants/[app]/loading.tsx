import { AppSkeleton } from '@/components/dashboard-app/app-switch';

/** The plant cards on their way (the server looks up the person's plants): the page's shape, as the tap showed it. */
export default function PlantCardsLoading() {
  return <AppSkeleton app="plants" />;
}
