import * as migration_20260810_194314_cms_content from './20260810_194314_cms_content'
import * as migration_20260811_173414_roles_permissions from './20260811_173414_roles_permissions'
import * as migration_20260812_152738 from './20260812_152738'
import * as migration_20260813_085107 from './20260813_085107'
import * as migration_20260813_134157_user_display_name_required from './20260813_134157_user_display_name_required'
import * as migration_20260813_141107_unique_user_display_name from './20260813_141107_unique_user_display_name'
import * as migration_20260813_153850_slack_system_icon from './20260813_153850_slack_system_icon'
import * as migration_20260813_203713 from './20260813_203713'
import * as migration_20260814_103530_documents from './20260814_103530_documents'
import * as migration_20260814_213808_member_profiles from './20260814_213808_member_profiles'
import * as migration_20260816_003649 from './20260816_003649'
import * as migration_20260816_010752_repair_footer_rich_text from './20260816_010752_repair_footer_rich_text'
import * as migration_20260816_130137_posts_layout from './20260816_130137_posts_layout'
import * as migration_20260816_150812_media_blocks from './20260816_150812_media_blocks'
import * as migration_20260816_193058_move_footer_settings_to_site_settings from './20260816_193058_move_footer_settings_to_site_settings'
import * as migration_20260816_205033_unified_web_permissions from './20260816_205033_unified_web_permissions'
import * as migration_20260818_151047_events from './20260818_151047_events'
import * as migration_20260818_151505_event_calendar_tracking from './20260818_151505_event_calendar_tracking'
import * as migration_20260818_164834_event_cycle_default_title from './20260818_164834_event_cycle_default_title'
import * as migration_20260818_181938_event_link_targets from './20260818_181938_event_link_targets'
import * as migration_20260821_092652_content_listing_index from './20260821_092652_content_listing_index'
import * as migration_20260823_001526_simplify_public_access from './20260823_001526_simplify_public_access'
import * as migration_20260823_103700_remove_orphan_document_versions from './20260823_103700_remove_orphan_document_versions'
import * as migration_20260823_232129 from './20260823_232129'
import * as migration_20260824_203157 from './20260824_203157'
import * as migration_20260826_101435_member_profile_views from './20260826_101435_member_profile_views'
import * as migration_20260901_172430 from './20260901_172430'
import * as migration_20260901_181553_homepage_groups_and_default_logo from './20260901_181553_homepage_groups_and_default_logo'
import * as migration_20260903_140650_column_layout from './20260903_140650_column_layout'
import * as migration_20260911_121201_raster_icon_library from './20260911_121201_raster_icon_library'
import * as migration_20260923_162345 from './20260923_162345'
import * as migration_20260927_204521_merge_event_tagline_into_excerpt from './20260927_204521_merge_event_tagline_into_excerpt'
import * as migration_20260928_085059 from './20260928_085059'
import * as migration_20260929_175646_payload_3_90_system_fields from './20260929_175646_payload_3_90_system_fields'
import * as migration_20261002_005947_universal_content_composition from './20261002_005947_universal_content_composition'
import * as migration_20261002_100150_remove_presented_link_accessible_label from './20261002_100150_remove_presented_link_accessible_label'
import * as migration_20261002_224408_unified_content_presentation from './20261002_224408_unified_content_presentation'
import * as migration_20261003_122622_content_presentation_frame_style from './20261003_122622_content_presentation_frame_style'
import * as migration_20261004_202800_content_presentation_compaction from './20261004_202800_content_presentation_compaction'
import * as migration_20261006_204500_repair_content_listing_relationships from './20261006_204500_repair_content_listing_relationships'
import * as migration_20261006_231853 from './20261006_231853'
import * as migration_20261006_235915_card_block_and_homepage_content from './20261006_235915_card_block_and_homepage_content'
import * as migration_20261007_125027_tabbed_content_block from './20261007_125027_tabbed_content_block'
import * as migration_20261007_133416_content_calendar_block from './20261007_133416_content_calendar_block'
import * as migration_20261007_144303_carousel_block from './20261007_144303_carousel_block'
import * as migration_20261008_142626_document_carousel_view from './20261008_142626_document_carousel_view'
import * as migration_20261008_151847_content_tiles_view from './20261008_151847_content_tiles_view'
import * as migration_20261008_210723_homepage_content_only from './20261008_210723_homepage_content_only'
import * as migration_20261015_122648_event_cycle_schedule from './20261015_122648_event_cycle_schedule'
import * as migration_20261015_175630_section_group_empty_child_behavior from './20261015_175630_section_group_empty_child_behavior'
import * as migration_20261015_204147_documents_listing_schema from './20261015_204147_documents_listing_schema'
import * as migration_20261015_204148_documents_listing_consolidation from './20261015_204148_documents_listing_consolidation'
import * as migration_20261016_001005_significant_date_listing_age from './20261016_001005_significant_date_listing_age'
import * as migration_20261024_164409_block_editor_layout_names from './20261024_164409_block_editor_layout_names'
import * as migration_20261024_224441_icon_library_batch_2 from './20261024_224441_icon_library_batch_2'
import * as migration_20261025_110924_icon_library_batch_3 from './20261025_110924_icon_library_batch_3'
import * as migration_20261025_163139 from './20261025_163139'
import * as migration_20261026_192840_global_drafts_and_content_trash from './20261026_192840_global_drafts_and_content_trash'
import * as migration_20261030_031527_listing_conditions from './20261030_031527_listing_conditions'
import * as migration_20261031_111620_listing_sources_and_block_consolidation from './20261031_111620_listing_sources_and_block_consolidation'
import * as migration_20261031_112000_remove_legacy_carousel_and_member_profiles_blocks from './20261031_112000_remove_legacy_carousel_and_member_profiles_blocks'
import * as migration_20261102_114056_related_content_listing from './20261102_114056_related_content_listing'
import * as migration_20261103_150000_page_template_permissions from './20261103_150000_page_template_permissions'
import * as migration_20261104_020601_page_templates_collection from './20261104_020601_page_templates_collection'
import * as migration_20261107_002214_page_template_composition from './20261107_002214_page_template_composition'
import * as migration_20261110_172309_listing_empty_relationships from './20261110_172309_listing_empty_relationships'
import * as migration_20261110_173806_listing_title_collation from './20261110_173806_listing_title_collation'
import * as migration_20261110_222548_remove_member_profile_club_activities from './20261110_222548_remove_member_profile_club_activities'
import * as migration_20261111_013820_block_text_styles from './20261111_013820_block_text_styles'
import * as migration_20261111_125928_current_item_fields from './20261111_125928_current_item_fields'
import * as migration_20261111_150257_spacer_block from './20261111_150257_spacer_block'
import * as migration_20261113_112823_content_audit_log from './20261113_112823_content_audit_log'
import * as migration_20261113_213205_retire_system_route_pages from './20261113_213205_retire_system_route_pages'
import * as migration_20261113_220423_remove_club_sections from './20261113_220423_remove_club_sections'
import * as migration_20261113_224355_inline_member_profile_photos from './20261113_224355_inline_member_profile_photos'
import * as migration_20261114_015429_user_groups from './20261114_015429_user_groups'
import * as migration_20261115_195332_remove_event_status from './20261115_195332_remove_event_status'
import * as migration_20261115_212154_locations from './20261115_212154_locations'
import * as migration_20261115_212155_index_locations from './20261115_212155_index_locations'
import * as migration_20261118_095451_content_audit_version_links from './20261118_095451_content_audit_version_links'
import * as migration_20261118_103310_listing_views from './20261118_103310_listing_views'
import * as migration_20261119_160227_listing_view_templates from './20261119_160227_listing_view_templates'
import * as migration_20261119_162628_listing_views_active from './20261119_162628_listing_views_active'
import * as migration_20261121_193551_content_search from './20261121_193551_content_search'
import * as migration_20261122_163000_topics_and_listing from './20261122_163000_topics_and_listing'
import * as migration_20261123_204500_content_attribution_and_owners from './20261123_204500_content_attribution_and_owners'
import * as migration_20261123_230710_tag_group_icons from './20261123_230710_tag_group_icons'
import * as migration_20261125_130227_optimized_media_images from './20261125_130227_optimized_media_images'
import * as migration_20261126_133004_admin_notice from './20261126_133004_admin_notice'
import * as migration_20261126_160000_rebuild_attributed_listing_index from './20261126_160000_rebuild_attributed_listing_index'
import * as migration_20261126_170412_event_preview_autosave from './20261126_170412_event_preview_autosave'
import * as migration_20261126_173843_raster_icon_library from './20261126_173843_raster_icon_library'
import * as migration_20261127_011400_remove_documents from './20261127_011400_remove_documents'
import * as migration_20261129_203309_attachment_listing_views from './20261129_203309_attachment_listing_views'
import * as migration_20261130_120000_blocks_as_json from './20261130_120000_blocks_as_json'
import * as migration_20261130_145203_member_profile_rpg_systems from './20261130_145203_member_profile_rpg_systems'
import * as migration_20261201_001525_password_policy from './20261201_001525_password_policy'

export const migrations = [
  {
    up: migration_20260810_194314_cms_content.up,
    down: migration_20260810_194314_cms_content.down,
    name: '20260810_194314_cms_content',
  },
  {
    up: migration_20260811_173414_roles_permissions.up,
    down: migration_20260811_173414_roles_permissions.down,
    name: '20260811_173414_roles_permissions',
  },
  {
    up: migration_20260812_152738.up,
    down: migration_20260812_152738.down,
    name: '20260812_152738',
  },
  {
    up: migration_20260813_085107.up,
    down: migration_20260813_085107.down,
    name: '20260813_085107',
  },
  {
    up: migration_20260813_134157_user_display_name_required.up,
    down: migration_20260813_134157_user_display_name_required.down,
    name: '20260813_134157_user_display_name_required',
  },
  {
    up: migration_20260813_141107_unique_user_display_name.up,
    down: migration_20260813_141107_unique_user_display_name.down,
    name: '20260813_141107_unique_user_display_name',
  },
  {
    up: migration_20260813_153850_slack_system_icon.up,
    down: migration_20260813_153850_slack_system_icon.down,
    name: '20260813_153850_slack_system_icon',
  },
  {
    up: migration_20260813_203713.up,
    down: migration_20260813_203713.down,
    name: '20260813_203713',
  },
  {
    up: migration_20260814_103530_documents.up,
    down: migration_20260814_103530_documents.down,
    name: '20260814_103530_documents',
  },
  {
    up: migration_20260814_213808_member_profiles.up,
    down: migration_20260814_213808_member_profiles.down,
    name: '20260814_213808_member_profiles',
  },
  {
    up: migration_20260816_003649.up,
    down: migration_20260816_003649.down,
    name: '20260816_003649',
  },
  {
    up: migration_20260816_010752_repair_footer_rich_text.up,
    down: migration_20260816_010752_repair_footer_rich_text.down,
    name: '20260816_010752_repair_footer_rich_text',
  },
  {
    up: migration_20260816_130137_posts_layout.up,
    down: migration_20260816_130137_posts_layout.down,
    name: '20260816_130137_posts_layout',
  },
  {
    up: migration_20260816_150812_media_blocks.up,
    down: migration_20260816_150812_media_blocks.down,
    name: '20260816_150812_media_blocks',
  },
  {
    up: migration_20260816_193058_move_footer_settings_to_site_settings.up,
    down: migration_20260816_193058_move_footer_settings_to_site_settings.down,
    name: '20260816_193058_move_footer_settings_to_site_settings',
  },
  {
    up: migration_20260816_205033_unified_web_permissions.up,
    down: migration_20260816_205033_unified_web_permissions.down,
    name: '20260816_205033_unified_web_permissions',
  },
  {
    up: migration_20260818_151047_events.up,
    down: migration_20260818_151047_events.down,
    name: '20260818_151047_events',
  },
  {
    up: migration_20260818_151505_event_calendar_tracking.up,
    down: migration_20260818_151505_event_calendar_tracking.down,
    name: '20260818_151505_event_calendar_tracking',
  },
  {
    up: migration_20260818_164834_event_cycle_default_title.up,
    down: migration_20260818_164834_event_cycle_default_title.down,
    name: '20260818_164834_event_cycle_default_title',
  },
  {
    up: migration_20260818_181938_event_link_targets.up,
    down: migration_20260818_181938_event_link_targets.down,
    name: '20260818_181938_event_link_targets',
  },
  {
    up: migration_20260821_092652_content_listing_index.up,
    down: migration_20260821_092652_content_listing_index.down,
    name: '20260821_092652_content_listing_index',
  },
  {
    up: migration_20260823_001526_simplify_public_access.up,
    down: migration_20260823_001526_simplify_public_access.down,
    name: '20260823_001526_simplify_public_access',
  },
  {
    up: migration_20260823_103700_remove_orphan_document_versions.up,
    down: migration_20260823_103700_remove_orphan_document_versions.down,
    name: '20260823_103700_remove_orphan_document_versions',
  },
  {
    up: migration_20260823_232129.up,
    down: migration_20260823_232129.down,
    name: '20260823_232129',
  },
  {
    up: migration_20260824_203157.up,
    down: migration_20260824_203157.down,
    name: '20260824_203157',
  },
  {
    up: migration_20260826_101435_member_profile_views.up,
    down: migration_20260826_101435_member_profile_views.down,
    name: '20260826_101435_member_profile_views',
  },
  {
    up: migration_20260901_172430.up,
    down: migration_20260901_172430.down,
    name: '20260901_172430',
  },
  {
    up: migration_20260901_181553_homepage_groups_and_default_logo.up,
    down: migration_20260901_181553_homepage_groups_and_default_logo.down,
    name: '20260901_181553_homepage_groups_and_default_logo',
  },
  {
    up: migration_20260903_140650_column_layout.up,
    down: migration_20260903_140650_column_layout.down,
    name: '20260903_140650_column_layout',
  },
  {
    up: migration_20260911_121201_raster_icon_library.up,
    down: migration_20260911_121201_raster_icon_library.down,
    name: '20260911_121201_raster_icon_library',
  },
  {
    up: migration_20260923_162345.up,
    down: migration_20260923_162345.down,
    name: '20260923_162345',
  },
  {
    up: migration_20260927_204521_merge_event_tagline_into_excerpt.up,
    down: migration_20260927_204521_merge_event_tagline_into_excerpt.down,
    name: '20260927_204521_merge_event_tagline_into_excerpt',
  },
  {
    up: migration_20260928_085059.up,
    down: migration_20260928_085059.down,
    name: '20260928_085059',
  },
  {
    up: migration_20260929_175646_payload_3_90_system_fields.up,
    down: migration_20260929_175646_payload_3_90_system_fields.down,
    name: '20260929_175646_payload_3_90_system_fields',
  },
  {
    up: migration_20261002_005947_universal_content_composition.up,
    down: migration_20261002_005947_universal_content_composition.down,
    name: '20261002_005947_universal_content_composition',
  },
  {
    up: migration_20261002_100150_remove_presented_link_accessible_label.up,
    down: migration_20261002_100150_remove_presented_link_accessible_label.down,
    name: '20261002_100150_remove_presented_link_accessible_label',
  },
  {
    up: migration_20261002_224408_unified_content_presentation.up,
    down: migration_20261002_224408_unified_content_presentation.down,
    name: '20261002_224408_unified_content_presentation',
  },
  {
    up: migration_20261003_122622_content_presentation_frame_style.up,
    down: migration_20261003_122622_content_presentation_frame_style.down,
    name: '20261003_122622_content_presentation_frame_style',
  },
  {
    up: migration_20261004_202800_content_presentation_compaction.up,
    down: migration_20261004_202800_content_presentation_compaction.down,
    name: '20261004_202800_content_presentation_compaction',
  },
  {
    up: migration_20261006_204500_repair_content_listing_relationships.up,
    down: migration_20261006_204500_repair_content_listing_relationships.down,
    name: '20261006_204500_repair_content_listing_relationships',
  },
  {
    up: migration_20261006_231853.up,
    down: migration_20261006_231853.down,
    name: '20261006_231853',
  },
  {
    up: migration_20261006_235915_card_block_and_homepage_content.up,
    down: migration_20261006_235915_card_block_and_homepage_content.down,
    name: '20261006_235915_card_block_and_homepage_content',
  },
  {
    up: migration_20261007_125027_tabbed_content_block.up,
    down: migration_20261007_125027_tabbed_content_block.down,
    name: '20261007_125027_tabbed_content_block',
  },
  {
    up: migration_20261007_133416_content_calendar_block.up,
    down: migration_20261007_133416_content_calendar_block.down,
    name: '20261007_133416_content_calendar_block',
  },
  {
    up: migration_20261007_144303_carousel_block.up,
    down: migration_20261007_144303_carousel_block.down,
    name: '20261007_144303_carousel_block',
  },
  {
    up: migration_20261008_142626_document_carousel_view.up,
    down: migration_20261008_142626_document_carousel_view.down,
    name: '20261008_142626_document_carousel_view',
  },
  {
    up: migration_20261008_151847_content_tiles_view.up,
    down: migration_20261008_151847_content_tiles_view.down,
    name: '20261008_151847_content_tiles_view',
  },
  {
    up: migration_20261008_210723_homepage_content_only.up,
    down: migration_20261008_210723_homepage_content_only.down,
    name: '20261008_210723_homepage_content_only',
  },
  {
    up: migration_20261015_122648_event_cycle_schedule.up,
    down: migration_20261015_122648_event_cycle_schedule.down,
    name: '20261015_122648_event_cycle_schedule',
  },
  {
    up: migration_20261015_175630_section_group_empty_child_behavior.up,
    down: migration_20261015_175630_section_group_empty_child_behavior.down,
    name: '20261015_175630_section_group_empty_child_behavior',
  },
  {
    up: migration_20261015_204147_documents_listing_schema.up,
    down: migration_20261015_204147_documents_listing_schema.down,
    name: '20261015_204147_documents_listing_schema',
  },
  {
    up: migration_20261015_204148_documents_listing_consolidation.up,
    down: migration_20261015_204148_documents_listing_consolidation.down,
    name: '20261015_204148_documents_listing_consolidation',
  },
  {
    up: migration_20261016_001005_significant_date_listing_age.up,
    down: migration_20261016_001005_significant_date_listing_age.down,
    name: '20261016_001005_significant_date_listing_age',
  },
  {
    up: migration_20261024_164409_block_editor_layout_names.up,
    down: migration_20261024_164409_block_editor_layout_names.down,
    name: '20261024_164409_block_editor_layout_names',
  },
  {
    up: migration_20261024_224441_icon_library_batch_2.up,
    down: migration_20261024_224441_icon_library_batch_2.down,
    name: '20261024_224441_icon_library_batch_2',
  },
  {
    up: migration_20261025_110924_icon_library_batch_3.up,
    down: migration_20261025_110924_icon_library_batch_3.down,
    name: '20261025_110924_icon_library_batch_3',
  },
  {
    up: migration_20261025_163139.up,
    down: migration_20261025_163139.down,
    name: '20261025_163139',
  },
  {
    up: migration_20261026_192840_global_drafts_and_content_trash.up,
    down: migration_20261026_192840_global_drafts_and_content_trash.down,
    name: '20261026_192840_global_drafts_and_content_trash',
  },
  {
    up: migration_20261030_031527_listing_conditions.up,
    down: migration_20261030_031527_listing_conditions.down,
    name: '20261030_031527_listing_conditions',
  },
  {
    up: migration_20261031_111620_listing_sources_and_block_consolidation.up,
    down: migration_20261031_111620_listing_sources_and_block_consolidation.down,
    name: '20261031_111620_listing_sources_and_block_consolidation',
  },
  {
    up: migration_20261031_112000_remove_legacy_carousel_and_member_profiles_blocks.up,
    down: migration_20261031_112000_remove_legacy_carousel_and_member_profiles_blocks.down,
    name: '20261031_112000_remove_legacy_carousel_and_member_profiles_blocks',
  },
  {
    up: migration_20261102_114056_related_content_listing.up,
    down: migration_20261102_114056_related_content_listing.down,
    name: '20261102_114056_related_content_listing',
  },
  {
    up: migration_20261103_150000_page_template_permissions.up,
    down: migration_20261103_150000_page_template_permissions.down,
    name: '20261103_150000_page_template_permissions',
  },
  {
    up: migration_20261104_020601_page_templates_collection.up,
    down: migration_20261104_020601_page_templates_collection.down,
    name: '20261104_020601_page_templates_collection',
  },
  {
    up: migration_20261107_002214_page_template_composition.up,
    down: migration_20261107_002214_page_template_composition.down,
    name: '20261107_002214_page_template_composition',
  },
  {
    up: migration_20261110_172309_listing_empty_relationships.up,
    down: migration_20261110_172309_listing_empty_relationships.down,
    name: '20261110_172309_listing_empty_relationships',
  },
  {
    up: migration_20261110_173806_listing_title_collation.up,
    down: migration_20261110_173806_listing_title_collation.down,
    name: '20261110_173806_listing_title_collation',
  },
  {
    up: migration_20261110_222548_remove_member_profile_club_activities.up,
    down: migration_20261110_222548_remove_member_profile_club_activities.down,
    name: '20261110_222548_remove_member_profile_club_activities',
  },
  {
    up: migration_20261111_013820_block_text_styles.up,
    down: migration_20261111_013820_block_text_styles.down,
    name: '20261111_013820_block_text_styles',
  },
  {
    up: migration_20261111_125928_current_item_fields.up,
    down: migration_20261111_125928_current_item_fields.down,
    name: '20261111_125928_current_item_fields',
  },
  {
    up: migration_20261111_150257_spacer_block.up,
    down: migration_20261111_150257_spacer_block.down,
    name: '20261111_150257_spacer_block',
  },
  {
    up: migration_20261113_112823_content_audit_log.up,
    down: migration_20261113_112823_content_audit_log.down,
    name: '20261113_112823_content_audit_log',
  },
  {
    up: migration_20261113_213205_retire_system_route_pages.up,
    down: migration_20261113_213205_retire_system_route_pages.down,
    name: '20261113_213205_retire_system_route_pages',
  },
  {
    up: migration_20261113_220423_remove_club_sections.up,
    down: migration_20261113_220423_remove_club_sections.down,
    name: '20261113_220423_remove_club_sections',
  },
  {
    up: migration_20261113_224355_inline_member_profile_photos.up,
    down: migration_20261113_224355_inline_member_profile_photos.down,
    name: '20261113_224355_inline_member_profile_photos',
  },
  {
    up: migration_20261114_015429_user_groups.up,
    down: migration_20261114_015429_user_groups.down,
    name: '20261114_015429_user_groups',
  },
  {
    up: migration_20261115_195332_remove_event_status.up,
    down: migration_20261115_195332_remove_event_status.down,
    name: '20261115_195332_remove_event_status',
  },
  {
    up: migration_20261115_212154_locations.up,
    down: migration_20261115_212154_locations.down,
    name: '20261115_212154_locations',
  },
  {
    up: migration_20261115_212155_index_locations.up,
    down: migration_20261115_212155_index_locations.down,
    name: '20261115_212155_index_locations',
  },
  {
    up: migration_20261118_095451_content_audit_version_links.up,
    down: migration_20261118_095451_content_audit_version_links.down,
    name: '20261118_095451_content_audit_version_links',
  },
  {
    up: migration_20261118_103310_listing_views.up,
    down: migration_20261118_103310_listing_views.down,
    name: '20261118_103310_listing_views',
  },
  {
    up: migration_20261119_160227_listing_view_templates.up,
    down: migration_20261119_160227_listing_view_templates.down,
    name: '20261119_160227_listing_view_templates',
  },
  {
    up: migration_20261119_162628_listing_views_active.up,
    down: migration_20261119_162628_listing_views_active.down,
    name: '20261119_162628_listing_views_active',
  },
  {
    up: migration_20261121_193551_content_search.up,
    down: migration_20261121_193551_content_search.down,
    name: '20261121_193551_content_search',
  },
  {
    up: migration_20261122_163000_topics_and_listing.up,
    down: migration_20261122_163000_topics_and_listing.down,
    name: '20261122_163000_topics_and_listing',
  },
  {
    up: migration_20261123_204500_content_attribution_and_owners.up,
    down: migration_20261123_204500_content_attribution_and_owners.down,
    name: '20261123_204500_content_attribution_and_owners',
  },
  {
    up: migration_20261123_230710_tag_group_icons.up,
    down: migration_20261123_230710_tag_group_icons.down,
    name: '20261123_230710_tag_group_icons',
  },
  {
    up: migration_20261125_130227_optimized_media_images.up,
    down: migration_20261125_130227_optimized_media_images.down,
    name: '20261125_130227_optimized_media_images',
  },
  {
    up: migration_20261126_133004_admin_notice.up,
    down: migration_20261126_133004_admin_notice.down,
    name: '20261126_133004_admin_notice',
  },
  {
    up: migration_20261126_160000_rebuild_attributed_listing_index.up,
    down: migration_20261126_160000_rebuild_attributed_listing_index.down,
    name: '20261126_160000_rebuild_attributed_listing_index',
  },
  {
    up: migration_20261126_170412_event_preview_autosave.up,
    down: migration_20261126_170412_event_preview_autosave.down,
    name: '20261126_170412_event_preview_autosave',
  },
  {
    up: migration_20261126_173843_raster_icon_library.up,
    down: migration_20261126_173843_raster_icon_library.down,
    name: '20261126_173843_raster_icon_library',
  },
  {
    up: migration_20261127_011400_remove_documents.up,
    down: migration_20261127_011400_remove_documents.down,
    name: '20261127_011400_remove_documents',
  },
  {
    up: migration_20261129_203309_attachment_listing_views.up,
    down: migration_20261129_203309_attachment_listing_views.down,
    name: '20261129_203309_attachment_listing_views',
  },
  {
    up: migration_20261130_120000_blocks_as_json.up,
    down: migration_20261130_120000_blocks_as_json.down,
    name: '20261130_120000_blocks_as_json',
  },
  {
    up: migration_20261130_145203_member_profile_rpg_systems.up,
    down: migration_20261130_145203_member_profile_rpg_systems.down,
    name: '20261130_145203_member_profile_rpg_systems',
  },
  {
    up: migration_20261201_001525_password_policy.up,
    down: migration_20261201_001525_password_policy.down,
    name: '20261201_001525_password_policy',
  },
]
