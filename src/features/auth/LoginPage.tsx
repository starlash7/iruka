import { t } from '../../shared/language';
import { Heading } from '@astryxdesign/core/Heading';
import { VStack } from '@astryxdesign/core/VStack';
import type { RoutePageProps } from '../../routes/paths';
import { IrukaTheme } from '../../ui/IrukaTheme';
import { LoginAccess } from './LoginAccess';
export default function LoginPage({ authEnabled = false }: RoutePageProps) {
  return (
    <IrukaTheme>
      <VStack gap={6} className="login-page">
        <Heading level={1}>{t('로그인')}</Heading>
        <LoginAccess enabled={authEnabled} />
      </VStack>
    </IrukaTheme>
  );
}
