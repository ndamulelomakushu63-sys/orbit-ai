import React, { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  Modal,
  FlatList,
  Dimensions,
  Platform,
  Alert,
} from 'react-native';
import { Swords, Check, X, ArrowLeft, ArrowRight, ShieldCheck } from 'lucide-react-native';
import { useCreatorX } from '../services/creatorxState';
import { Competition, CompetitionEntry } from '../types';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const ArenaScreen: React.FC<{ navigation?: any }> = ({ navigation }) => {
  const { competitions, votedEntryIds, voteForEntry } = useCreatorX();
  const [activeTab, setActiveTab] = useState<'live' | 'upcoming' | 'ended'>('live');
  const [selectedComp, setSelectedComp] = useState<Competition | null>(null);

  const filteredCompetitions = competitions.filter((c) => c.status === activeTab);

  const handleVote = (entryId: string) => {
    if (!selectedComp) return;
    const res = voteForEntry(selectedComp.id, entryId);
    Alert.alert(res.success ? 'Vote Verified' : 'Vote Notice', res.message);
    if (res.success) {
      setSelectedComp((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          totalVotes: prev.totalVotes + 1,
          entries: prev.entries.map((e) =>
            e.id === entryId ? { ...e, votesCount: e.votesCount + 1 } : e
          ),
        };
      });
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Arena</Text>
        <Text style={styles.subtitle}>Talent tournaments and verified community voting.</Text>

        {/* Status Filters: Live | Upcoming | Hall of Fame */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'live' && styles.tabBtnActive]}
            onPress={() => setActiveTab('live')}
          >
            <Text style={[styles.tabText, activeTab === 'live' && styles.tabTextActive]}>
              Live Battles
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'upcoming' && styles.tabBtnActive]}
            onPress={() => setActiveTab('upcoming')}
          >
            <Text style={[styles.tabText, activeTab === 'upcoming' && styles.tabTextActive]}>
              Upcoming
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'ended' && styles.tabBtnActive]}
            onPress={() => setActiveTab('ended')}
          >
            <Text style={[styles.tabText, activeTab === 'ended' && styles.tabTextActive]}>
              Completed
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {filteredCompetitions.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No competitions in this section</Text>
            <Text style={styles.emptySubtitle}>Check back soon for new open Arena battle rounds.</Text>
          </View>
        ) : (
          filteredCompetitions.map((comp) => (
            <TouchableOpacity
              key={comp.id}
              style={styles.compCard}
              activeOpacity={0.88}
              onPress={() => setSelectedComp(comp)}
            >
              <Image source={{ uri: comp.bannerUrl }} style={styles.bannerImg} />
              <View style={styles.compMeta}>
                <View style={styles.categoryLine}>
                  <Text style={styles.categoryBadge}>{comp.category.toUpperCase()}</Text>
                  <Text style={styles.deadlineText}>· {comp.deadline}</Text>
                </View>
                <Text style={styles.compTitle}>{comp.title}</Text>
                <Text style={styles.compDesc} numberOfLines={2}>
                  {comp.description}
                </Text>

                <View style={styles.footerRow}>
                  <Text style={styles.prizeText}>{comp.prizePool}</Text>
                  <View style={styles.viewAction}>
                    <Text style={styles.viewActionText}>View Details</Text>
                    <ArrowRight size={14} color="#2563EB" />
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Competition Details & Voting Modal */}
      {selectedComp && (
        <Modal
          visible={!!selectedComp}
          animationType="slide"
          onRequestClose={() => setSelectedComp(null)}
        >
          <View style={styles.modalContainer}>
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <TouchableOpacity onPress={() => setSelectedComp(null)} style={styles.backBtn}>
                <ArrowLeft size={20} color="#09090B" />
              </TouchableOpacity>
              <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                {selectedComp.title}
              </Text>
              <View style={{ width: 24 }} />
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              {/* Cover Banner */}
              <Image source={{ uri: selectedComp.bannerUrl }} style={styles.modalBanner} />

              <View style={styles.modalDetails}>
                <Text style={styles.modalCategory}>{selectedComp.category.toUpperCase()}</Text>
                <Text style={styles.modalTitle}>{selectedComp.title}</Text>
                <Text style={styles.modalDesc}>{selectedComp.description}</Text>

                <View style={styles.prizeHighlight}>
                  <Text style={styles.prizeHighlightLabel}>Prize Pool</Text>
                  <Text style={styles.prizeHighlightValue}>{selectedComp.prizePool}</Text>
                </View>

                {/* Submissions Section */}
                <View style={styles.sectionHeaderRow}>
                  <Text style={styles.modalSectionTitle}>OFFICIAL ENTRIES ({selectedComp.entries.length})</Text>
                  <TouchableOpacity
                    onPress={() => {
                      setSelectedComp(null);
                      navigation?.navigate?.('Create');
                    }}
                  >
                    <Text style={styles.enterAction}>Enter Competition</Text>
                  </TouchableOpacity>
                </View>

                {selectedComp.entries.length === 0 ? (
                  <View style={styles.emptyEntries}>
                    <Text style={styles.emptyEntriesText}>No entries submitted yet.</Text>
                    <TouchableOpacity
                      style={styles.firstEntryBtn}
                      onPress={() => {
                        setSelectedComp(null);
                        navigation?.navigate?.('Create');
                      }}
                    >
                      <Text style={styles.firstEntryBtnText}>Submit First Entry</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  selectedComp.entries.map((entry) => {
                    const hasVotedThis = votedEntryIds.has(`${selectedComp.id}:${entry.id}`);
                    return (
                      <View key={entry.id} style={styles.entryRow}>
                        <Image source={{ uri: entry.creator.avatarUrl }} style={styles.entryAvatar} />
                        <View style={styles.entryInfo}>
                          <Text style={styles.entryCreator}>{entry.creator.displayName}</Text>
                          <Text style={styles.entryCaption} numberOfLines={1}>
                            {entry.caption}
                          </Text>
                          <Text style={styles.entryVotes}>{entry.votesCount} votes</Text>
                        </View>
                        <TouchableOpacity
                          style={[styles.voteBtn, hasVotedThis && styles.voteBtnVoted]}
                          onPress={() => handleVote(entry.id)}
                          disabled={hasVotedThis}
                        >
                          {hasVotedThis ? (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Check size={12} color="#71717A" strokeWidth={3} />
                              <Text style={styles.voteBtnTextVoted}>Voted</Text>
                            </View>
                          ) : (
                            <Text style={styles.voteBtnText}>Vote</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    );
                  })
                )}
              </View>
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : 24,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#09090B',
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 12,
    color: '#71717A',
    marginTop: 2,
    marginBottom: 10,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
    paddingTop: 4,
  },
  tabBtn: {
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabBtnActive: {
    borderBottomColor: '#09090B',
  },
  tabText: {
    fontSize: 13,
    color: '#71717A',
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#09090B',
    fontWeight: '700',
  },
  scrollBody: {
    padding: 16,
    paddingBottom: 30,
  },
  emptyBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#09090B',
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 12,
    color: '#71717A',
  },
  compCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E4E4E7',
    overflow: 'hidden',
    marginBottom: 16,
  },
  bannerImg: {
    width: '100%',
    height: 140,
    backgroundColor: '#F4F4F5',
  },
  compMeta: {
    padding: 14,
  },
  categoryLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  categoryBadge: {
    fontSize: 10,
    fontWeight: '800',
    color: '#2563EB',
    letterSpacing: 0.5,
  },
  deadlineText: {
    fontSize: 11,
    color: '#71717A',
    marginLeft: 4,
  },
  compTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#09090B',
    marginBottom: 4,
  },
  compDesc: {
    fontSize: 12,
    color: '#71717A',
    lineHeight: 17,
    marginBottom: 10,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F4F4F5',
  },
  prizeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  viewAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewActionText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#2563EB',
  },
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 52 : 24,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  backBtn: {
    padding: 4,
  },
  modalHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#09090B',
    maxWidth: 240,
  },
  modalBody: {
    paddingBottom: 30,
  },
  modalBanner: {
    width: '100%',
    height: 180,
    backgroundColor: '#F4F4F5',
  },
  modalDetails: {
    padding: 16,
  },
  modalCategory: {
    fontSize: 11,
    fontWeight: '800',
    color: '#2563EB',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: '#09090B',
    marginBottom: 6,
  },
  modalDesc: {
    fontSize: 13,
    color: '#71717A',
    lineHeight: 18,
    marginBottom: 14,
  },
  prizeHighlight: {
    backgroundColor: '#F4F4F5',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
  },
  prizeHighlightLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#71717A',
    textTransform: 'uppercase',
  },
  prizeHighlightValue: {
    fontSize: 13,
    fontWeight: '800',
    color: '#09090B',
    marginTop: 2,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalSectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#71717A',
    letterSpacing: 0.5,
  },
  enterAction: {
    fontSize: 12,
    fontWeight: '700',
    color: '#2563EB',
  },
  emptyEntries: {
    paddingVertical: 24,
    alignItems: 'center',
  },
  emptyEntriesText: {
    fontSize: 12,
    color: '#71717A',
    marginBottom: 10,
  },
  firstEntryBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#2563EB',
  },
  firstEntryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F4F4F5',
  },
  entryAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    marginRight: 10,
  },
  entryInfo: {
    flex: 1,
  },
  entryCreator: {
    fontSize: 12,
    fontWeight: '700',
    color: '#09090B',
  },
  entryCaption: {
    fontSize: 11,
    color: '#71717A',
    marginTop: 1,
  },
  entryVotes: {
    fontSize: 10,
    color: '#A1A1AA',
    marginTop: 2,
  },
  voteBtn: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#2563EB',
  },
  voteBtnVoted: {
    backgroundColor: '#F4F4F5',
  },
  voteBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  voteBtnTextVoted: {
    fontSize: 11,
    fontWeight: '600',
    color: '#71717A',
  },
});
