import { redirect } from 'next/navigation';

// Results are shown inside the room itself, where the participant's private session lives.
export default async function ResultsRedirect({ params }: { params: Promise<{ roomId: string }> }) {
  redirect(`/interview/${(await params).roomId}`);
}
