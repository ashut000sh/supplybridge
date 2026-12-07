import { LuCompass } from 'react-icons/lu';
import { Button, Card, EmptyState } from '../components/ui.jsx';

export default function NotFound({ message = 'The page you are looking for does not exist.' }) {
  return <Card><EmptyState icon={LuCompass} title="Page not found" message={message} action={<Button to="/dashboard">Back to dashboard</Button>} /></Card>;
}
