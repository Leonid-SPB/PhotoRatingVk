import { useMemo, useState, type FormEvent } from 'react';
import {
  Avatar,
  Button,
  Div,
  FormItem,
  FormStatus,
  IconButton,
  Input,
  ModalPage,
  ModalPageHeader,
  PanelHeaderButton,
  Placeholder,
  Search,
  SimpleCell,
  Spinner,
  Tabs,
  TabsItem,
} from '@vkontakte/vkui';
import {
  Icon20DeleteOutline,
  Icon20UsersOutline,
  Icon24Cancel,
  Icon28UserOutline,
} from '@vkontakte/icons';
import { parseTargetInput } from '../../domain/targetParser';
import type { RatingTarget, RecentTargetEntry } from '../../domain/types';
import { useI18n } from '../../i18n';
import type { GrantedScopes } from '../../store/useRatingStore';

type PickerTab = 'friends' | 'communities' | 'link' | 'recent';

interface TargetPickerModalProps {
  id: string;
  onClose: () => void;
  grantedScopes: GrantedScopes;
  selfTarget: RatingTarget | null;
  friends: RatingTarget[];
  communities: RatingTarget[];
  recentTargets: RecentTargetEntry[];
  onSelectTarget: (target: RatingTarget) => void;
  onResolveInput: (rawInput: string) => Promise<RatingTarget | null>;
  onGrantScope: (scope: 'friends' | 'groups') => Promise<void>;
  onRemoveRecent: (ownerId: number) => void;
  onClearRecent: () => void;
}

export function TargetPickerModal({
  id,
  onClose,
  grantedScopes,
  selfTarget,
  friends,
  communities,
  recentTargets,
  onSelectTarget,
  onResolveInput,
  onGrantScope,
  onRemoveRecent,
  onClearRecent,
}: TargetPickerModalProps) {
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<PickerTab>('friends');
  const [searchQuery, setSearchQuery] = useState('');
  const [linkInput, setLinkInput] = useState('');
  const [resolving, setResolving] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [grantingScope, setGrantingScope] = useState<'friends' | 'groups' | null>(null);

  const handleRequestScope = async (scope: 'friends' | 'groups') => {
    setGrantingScope(scope);
    try {
      await onGrantScope(scope);
    } finally {
      setGrantingScope(null);
    }
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredFriends = useMemo(() => {
    const base = selfTarget ? [selfTarget, ...friends] : friends;
    if (!normalizedQuery) return base;
    return base.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.screenName.toLowerCase().includes(normalizedQuery),
    );
  }, [selfTarget, friends, normalizedQuery]);

  const filteredCommunities = useMemo(() => {
    if (!normalizedQuery) return communities;
    return communities.filter(
      (item) =>
        item.title.toLowerCase().includes(normalizedQuery) ||
        item.screenName.toLowerCase().includes(normalizedQuery),
    );
  }, [communities, normalizedQuery]);

  const handlePick = (target: RatingTarget) => {
    onSelectTarget(target);
    onClose();
  };

  const handleResolveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setResolveError(null);

    const parsed = parseTargetInput(linkInput);
    if (parsed.kind === 'invalid') {
      setResolveError(t('targetInvalidInput'));
      return;
    }

    setResolving(true);
    try {
      const target = await onResolveInput(linkInput);
      if (!target) {
        setResolveError(t('targetNotFound'));
        return;
      }
      handlePick(target);
    } catch (err) {
      setResolveError(err instanceof Error ? err.message : t('targetNotFound'));
    } finally {
      setResolving(false);
    }
  };

  const getCommunitySubtypeLabel = (subtype?: RatingTarget['communitySubtype']) => {
    if (subtype === 'page') return t('targetTypePage');
    if (subtype === 'event') return t('targetTypeEvent');
    return t('targetTypeGroup');
  };

  return (
    <ModalPage
      id={id}
      className="pr-target-picker-modal"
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
          <span className="pr-modal-title">{t('targetSelectTitle')}</span>
        </ModalPageHeader>
      }
    >
      <div className="pr-picker-shell">
        <Tabs mode="secondary" className="pr-picker-tabs">
          <TabsItem
            selected={activeTab === 'friends'}
            onClick={() => {
              setActiveTab('friends');
              setSearchQuery('');
            }}
          >
            {t('targetTabFriends')}
          </TabsItem>
          <TabsItem
            selected={activeTab === 'communities'}
            onClick={() => {
              setActiveTab('communities');
              setSearchQuery('');
            }}
          >
            {t('targetTabCommunities')}
          </TabsItem>
          <TabsItem
            selected={activeTab === 'link'}
            onClick={() => {
              setActiveTab('link');
              setResolveError(null);
            }}
          >
            {t('targetTabLinkId')}
          </TabsItem>
          <TabsItem
            selected={activeTab === 'recent'}
            onClick={() => {
              setActiveTab('recent');
            }}
          >
            {t('targetTabRecent')}
            {recentTargets.length > 0 ? ` (${recentTargets.length})` : ''}
          </TabsItem>
        </Tabs>

        <div className="pr-picker-body">
          {activeTab === 'friends' && (
            <div className="pr-picker-tab-pane">
              <Search
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('targetSearchPlaceholder')}
              />

              {!grantedScopes.friends && (
                <Placeholder
                  title={t('targetGrantFriendsTitle')}
                  action={
                    <Button
                      size="m"
                      disabled={grantingScope !== null}
                      before={grantingScope === 'friends' ? <Spinner size="s" /> : undefined}
                      onClick={() => void handleRequestScope('friends')}
                    >
                      {grantingScope === 'friends' ? t('targetLoadingList') : t('targetGrantBtn')}
                    </Button>
                  }
                >
                  {t('targetGrantFriendsText')}
                </Placeholder>
              )}

              {filteredFriends.length === 0 ? (
                <Placeholder>{t('targetEmptyFriends')}</Placeholder>
              ) : (
                <div className="pr-picker-list">
                  {filteredFriends.map((user) => (
                    <SimpleCell
                      key={user.ownerId}
                      onClick={() => handlePick(user)}
                      before={<Avatar size={40} src={user.avatarUrl} fallbackIcon={<Icon28UserOutline />} />}
                      subtitle={`${user.isSelf ? `${t('targetSelf')} · ` : ''}@${user.screenName}`}
                    >
                      {user.title}
                    </SimpleCell>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'communities' && (
            <div className="pr-picker-tab-pane">
              <Search
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('targetSearchPlaceholder')}
              />

              {!grantedScopes.groups ? (
                <Placeholder
                  title={t('targetGrantGroupsTitle')}
                  action={
                    <Button
                      size="m"
                      disabled={grantingScope !== null}
                      before={grantingScope === 'groups' ? <Spinner size="s" /> : undefined}
                      onClick={() => void handleRequestScope('groups')}
                    >
                      {grantingScope === 'groups' ? t('targetLoadingList') : t('targetGrantBtn')}
                    </Button>
                  }
                >
                  {t('targetGrantGroupsText')}
                </Placeholder>
              ) : filteredCommunities.length === 0 ? (
                <Placeholder>{t('targetEmptyCommunities')}</Placeholder>
              ) : (
                <div className="pr-picker-list">
                  {filteredCommunities.map((group) => (
                    <SimpleCell
                      key={group.ownerId}
                      onClick={() => handlePick(group)}
                      before={
                        <Avatar
                          size={40}
                          src={group.avatarUrl}
                          fallbackIcon={<Icon20UsersOutline width={24} height={24} />}
                        />
                      }
                      subtitle={`${getCommunitySubtypeLabel(group.communitySubtype)} · @${group.screenName}`}
                    >
                      {group.title}
                    </SimpleCell>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'link' && (
            <form
              className="pr-picker-tab-pane"
              onSubmit={(e) => void handleResolveSubmit(e)}
            >
              <FormItem top={t('targetTabLinkId')}>
                <Input
                  value={linkInput}
                  onChange={(e) => {
                    setLinkInput(e.target.value);
                    setResolveError(null);
                  }}
                  placeholder={t('targetPlaceholder')}
                  disabled={resolving}
                />
              </FormItem>

              {resolveError && (
                <Div>
                  <FormStatus mode="error">{resolveError}</FormStatus>
                </Div>
              )}

              <Div>
                <Button
                  type="submit"
                  size="l"
                  stretched
                  disabled={resolving || linkInput.trim().length === 0}
                  before={resolving ? <Spinner size="s" /> : undefined}
                >
                  {resolving ? t('targetResolving') : t('targetResolveBtn')}
                </Button>
              </Div>
            </form>
          )}

          {activeTab === 'recent' && (
            <div className="pr-picker-tab-pane">
              {recentTargets.length === 0 ? (
                <Placeholder>{t('targetEmptyRecent')}</Placeholder>
              ) : (
                <>
                  <div className="pr-picker-list">
                    {recentTargets.map((entry) => (
                      <SimpleCell
                        key={entry.ownerId}
                        onClick={() =>
                          handlePick({
                            ownerId: entry.ownerId,
                            entityType: entry.entityType,
                            communitySubtype: entry.communitySubtype,
                            screenName: entry.screenName,
                            title: entry.title,
                            avatarUrl: entry.avatarUrl,
                          })
                        }
                        before={
                          <Avatar
                            size={40}
                            src={entry.avatarUrl}
                            fallbackIcon={
                              entry.entityType === 'community' ? (
                                <Icon20UsersOutline width={24} height={24} />
                              ) : (
                                <Icon28UserOutline />
                              )
                            }
                          />
                        }
                        subtitle={`@${entry.screenName}`}
                        after={
                          <IconButton
                            label={t('taskDiscardBtn')}
                            title={t('taskDiscardBtn')}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveRecent(entry.ownerId);
                            }}
                          >
                            <Icon20DeleteOutline />
                          </IconButton>
                        }
                      >
                        {entry.title}
                      </SimpleCell>
                    ))}
                  </div>
                  <Div>
                    <Button mode="tertiary" appearance="negative" stretched onClick={onClearRecent}>
                      {t('targetClearRecent')}
                    </Button>
                  </Div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </ModalPage>
  );
}
