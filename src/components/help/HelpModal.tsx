import {
  Accordion,
  Button,
  Div,
  Footnote,
  Group,
  Header,
  ModalPage,
  ModalPageHeader,
  PanelHeaderButton,
  Separator,
  Text,
} from '@vkontakte/vkui';
import { Icon24Cancel } from '@vkontakte/icons';
import { APP_CONFIG } from '../../config/constants';
import { useI18n } from '../../i18n';
import { HELP_CONTENT, OPEN_SOURCE_CREDITS } from '../../i18n/helpContent';

interface HelpModalProps {
  id: string;
  onClose: () => void;
  onOpenLink: (url: string) => void;
}

export function HelpModal({ id, onClose, onOpenLink }: HelpModalProps) {
  const { t, language } = useI18n();
  const guide = language === 'en' ? HELP_CONTENT.en : HELP_CONTENT.ru;

  return (
    <ModalPage
      id={id}
      className="pr-help-modal"
      dynamicContentHeight
      hideCloseButton
      onClose={onClose}
      header={
        <ModalPageHeader
          after={
            <PanelHeaderButton aria-label={t('close')} title={t('close')} onClick={onClose}>
              <Icon24Cancel />
            </PanelHeaderButton>
          }
        >
          <span className="pr-modal-title">{t('helpButton')}</span>
        </ModalPageHeader>
      }
    >
      <Group header={<Header>{guide.overviewHeading}</Header>}>
        <Div>
          <Text style={{ marginBottom: 10 }}>{guide.overviewIntro}</Text>
          <Text weight="2" style={{ marginBottom: 6 }}>
            {guide.featuresHeading}
          </Text>
          <ul className="pr-help-list">
            {guide.features.map((feat) => (
              <li key={feat.title}>
                <Text>
                  <strong>{feat.title}:</strong> {feat.description}
                </Text>
              </li>
            ))}
          </ul>
        </Div>
      </Group>

      <Group header={<Header>{guide.howToHeading}</Header>}>
        {guide.howTos.map((item, idx) => (
          <Accordion key={item.id} id={`pr-help-${item.id}`} defaultExpanded={idx === 0}>
            <Accordion.Summary multiline>
              <Text weight="2">{item.title}</Text>
            </Accordion.Summary>
            <Accordion.Content>
              <Div>
                <ol className="pr-help-steps">
                  {item.steps.map((step, sIdx) => (
                    <li key={sIdx}>
                      <Text>{step}</Text>
                    </li>
                  ))}
                </ol>
                {item.tip && (
                  <Footnote className="pr-muted" style={{ marginTop: 8 }}>
                    {item.tip}
                  </Footnote>
                )}
              </Div>
            </Accordion.Content>
          </Accordion>
        ))}
      </Group>

      <Group header={<Header>{guide.faqHeading}</Header>}>
        {guide.faqs.map((faq) => (
          <Accordion key={faq.id} id={`pr-faq-${faq.id}`}>
            <Accordion.Summary multiline>
              <Text weight="2">{faq.question}</Text>
            </Accordion.Summary>
            <Accordion.Content>
              <Div>
                <Text>{faq.answer}</Text>
              </Div>
            </Accordion.Content>
          </Accordion>
        ))}
      </Group>

      <Group header={<Header>{guide.supportHeading}</Header>}>
        <Div>
          <Text style={{ marginBottom: 10 }}>{guide.supportIntro}</Text>
          <div className="pr-inline-actions" style={{ marginBottom: 10 }}>
            <Button
              size="s"
              mode="secondary"
              onClick={() => onOpenLink(APP_CONFIG.SUPPORT_GROUP_URL)}
            >
              {t('footerSupport')}
            </Button>
            <Button
              size="s"
              mode="tertiary"
              onClick={() => onOpenLink(APP_CONFIG.AUTHOR_URL)}
            >
              {guide.supportAuthorLabel}
            </Button>
          </div>
          <Footnote className="pr-muted">
            {guide.appLicenseNotice} (v{APP_CONFIG.APP_VERSION})
          </Footnote>
        </Div>

        <Separator />

        <Accordion id="pr-help-oss">
          <Accordion.Summary multiline>
            <Footnote>{guide.licensesAccordionTitle}</Footnote>
          </Accordion.Summary>
          <Accordion.Content>
            <Div>
              <ul className="pr-help-list">
                {OPEN_SOURCE_CREDITS.map((credit) => (
                  <li key={credit.name}>
                    <Footnote>
                      <strong>{credit.name}</strong> ({credit.license}) — {credit.copyright}
                    </Footnote>
                  </li>
                ))}
              </ul>
            </Div>
          </Accordion.Content>
        </Accordion>
      </Group>
    </ModalPage>
  );
}
