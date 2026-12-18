
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "activity_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity_id": string | null,"entity_title": string | null,"entity_type": string,"id": number,"metadata": NonNullable<Json>,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_title"?: string | null,"entity_type": string,"id"?: never,"metadata"?: NonNullable<Json>,"workspace_id": string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity_id"?: string | null,"entity_title"?: string | null,"entity_type"?: string,"id"?: never,"metadata"?: NonNullable<Json>,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "activity_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "activity_log_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"channels": {
                  Row: {
                    "archived_at": string | null,"created_at": string,"created_by": string | null,"id": string,"kind": string,"name": string,"topic": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"name": string,"topic"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"topic"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "channels_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "channels_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "author_id": string | null,"body": string,"created_at": string,"deleted_at": string | null,"edited_at": string | null,"id": string,"is_feedback": boolean,"mentions": (string)[],"parent_id": string | null,"target_id": string,"target_type": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: string,"is_feedback"?: boolean,"mentions"?: (string)[],"parent_id"?: string | null,"target_id": string,"target_type": string,"workspace_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: string,"is_feedback"?: boolean,"mentions"?: (string)[],"parent_id"?: string | null,"target_id"?: string,"target_type"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "created_at": string,"created_by": string | null,"ends_at": string | null,"id": string,"kind": string,"location": string | null,"notes": string | null,"starts_at": string,"title": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"kind"?: string,"location"?: string | null,"notes"?: string | null,"starts_at": string,"title": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"id"?: string,"kind"?: string,"location"?: string | null,"notes"?: string | null,"starts_at"?: string,"title"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"finding_questions": {
                  Row: {
                    "finding_id": string,"question_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "finding_id": string,"question_id": string,"workspace_id": string
                  }
                  Update: {
                    "finding_id"?: string,"question_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "finding_questions_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_questions_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "research_questions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_questions_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"finding_sources": {
                  Row: {
                    "created_at": string,"created_by": string | null,"finding_id": string,"id": string,"kind": string,"note_id": string | null,"page_ref": string | null,"quote": string | null,"resource_id": string | null,"section": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"finding_id": string,"id"?: string,"kind"?: string,"note_id"?: string | null,"page_ref"?: string | null,"quote"?: string | null,"resource_id"?: string | null,"section"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"finding_id"?: string,"id"?: string,"kind"?: string,"note_id"?: string | null,"page_ref"?: string | null,"quote"?: string | null,"resource_id"?: string | null,"section"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "finding_sources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_sources_finding_id_fkey"
      columns: ["finding_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_sources_note_fk"
      columns: ["note_id"]
isOneToOne: false
      referencedRelation: "notes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_sources_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "finding_sources_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"findings": {
                  Row: {
                    "body": string,"category": string | null,"confidence": Database["public"]['Enums']["confidence_level"],"contradictory_evidence": string | null,"contributor_id": string | null,"created_at": string,"id": string,"reviewer_id": string | null,"search": unknown,"status": Database["public"]['Enums']["finding_status"],"title": string,"updated_at": string,"verified_at": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"category"?: string | null,"confidence"?: Database["public"]['Enums']["confidence_level"],"contradictory_evidence"?: string | null,"contributor_id"?: string | null,"created_at"?: string,"id"?: string,"reviewer_id"?: string | null,"search"?: never,"status"?: Database["public"]['Enums']["finding_status"],"title": string,"updated_at"?: string,"verified_at"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "body"?: string,"category"?: string | null,"confidence"?: Database["public"]['Enums']["confidence_level"],"contradictory_evidence"?: string | null,"contributor_id"?: string | null,"created_at"?: string,"id"?: string,"reviewer_id"?: string | null,"search"?: never,"status"?: Database["public"]['Enums']["finding_status"],"title"?: string,"updated_at"?: string,"verified_at"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "findings_contributor_id_fkey"
      columns: ["contributor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "findings_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"folders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": string,"name": string,"parent_id": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"name": string,"parent_id"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"parent_id"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "folders_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "folders_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "folders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "folders_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"created_at": string,"declined_at": string | null,"email": string | null,"expires_at": string,"id": string,"invited_by": string | null,"revoked_at": string | null,"role": Database["public"]['Enums']["workspace_role"],"token_hash": string,"use_count": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"declined_at"?: string | null,"email"?: string | null,"expires_at": string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["workspace_role"],"token_hash": string,"use_count"?: number,"workspace_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"created_at"?: string,"declined_at"?: string | null,"email"?: string | null,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"revoked_at"?: string | null,"role"?: Database["public"]['Enums']["workspace_role"],"token_hash"?: string,"use_count"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_accepted_by_fkey"
      columns: ["accepted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"literature_columns": {
                  Row: {
                    "created_at": string,"id": string,"label": string,"position": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"label": string,"position"?: number,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"label"?: string,"position"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "literature_columns_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"literature_reviews": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"created_at": string,"custom": NonNullable<Json>,"dataset": string | null,"evaluation_metrics": string | null,"exclusion_reason": string | null,"id": string,"limitations": string | null,"main_findings": string | null,"methodology": string | null,"objective": string | null,"relevance": string | null,"research_gaps": string | null,"research_questions": string | null,"resource_id": string,"reviewer_id": string | null,"sample_size": string | null,"screening_status": Database["public"]['Enums']["screening_status"],"strengths": string | null,"supporting_pages": string | null,"updated_at": string,"weaknesses": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"custom"?: NonNullable<Json>,"dataset"?: string | null,"evaluation_metrics"?: string | null,"exclusion_reason"?: string | null,"id"?: string,"limitations"?: string | null,"main_findings"?: string | null,"methodology"?: string | null,"objective"?: string | null,"relevance"?: string | null,"research_gaps"?: string | null,"research_questions"?: string | null,"resource_id": string,"reviewer_id"?: string | null,"sample_size"?: string | null,"screening_status"?: Database["public"]['Enums']["screening_status"],"strengths"?: string | null,"supporting_pages"?: string | null,"updated_at"?: string,"weaknesses"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"created_at"?: string,"custom"?: NonNullable<Json>,"dataset"?: string | null,"evaluation_metrics"?: string | null,"exclusion_reason"?: string | null,"id"?: string,"limitations"?: string | null,"main_findings"?: string | null,"methodology"?: string | null,"objective"?: string | null,"relevance"?: string | null,"research_gaps"?: string | null,"research_questions"?: string | null,"resource_id"?: string,"reviewer_id"?: string | null,"sample_size"?: string | null,"screening_status"?: Database["public"]['Enums']["screening_status"],"strengths"?: string | null,"supporting_pages"?: string | null,"updated_at"?: string,"weaknesses"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "literature_reviews_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "literature_reviews_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: true
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "literature_reviews_reviewer_id_fkey"
      columns: ["reviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "literature_reviews_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "author_id": string | null,"body": string,"channel_id": string,"created_at": string,"deleted_at": string | null,"edited_at": string | null,"id": string,"is_decision": boolean,"is_pinned": boolean,"mentions": (string)[],"parent_id": string | null,"resource_id": string | null,"search": unknown,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body": string,"channel_id": string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: string,"is_decision"?: boolean,"is_pinned"?: boolean,"mentions"?: (string)[],"parent_id"?: string | null,"resource_id"?: string | null,"search"?: never,"workspace_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"channel_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: string,"is_decision"?: boolean,"is_pinned"?: boolean,"mentions"?: (string)[],"parent_id"?: string | null,"resource_id"?: string | null,"search"?: never,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_channel_id_fkey"
      columns: ["channel_id"]
isOneToOne: false
      referencedRelation: "channels"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"milestones": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"description": string | null,"due_date": string | null,"id": string,"position": number,"start_date": string | null,"title": string,"weight": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"position"?: number,"start_date"?: string | null,"title": string,"weight"?: number,"workspace_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"description"?: string | null,"due_date"?: string | null,"id"?: string,"position"?: number,"start_date"?: string | null,"title"?: string,"weight"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "milestones_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"note_versions": {
                  Row: {
                    "content": NonNullable<Json>,"content_text": string,"created_at": string,"edited_by": string | null,"id": string,"note_id": string,"title": string,"version": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"content_text"?: string,"created_at"?: string,"edited_by"?: string | null,"id"?: string,"note_id": string,"title": string,"version": number,"workspace_id": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"content_text"?: string,"created_at"?: string,"edited_by"?: string | null,"id"?: string,"note_id"?: string,"title"?: string,"version"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "note_versions_edited_by_fkey"
      columns: ["edited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "note_versions_note_id_fkey"
      columns: ["note_id"]
isOneToOne: false
      referencedRelation: "notes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "note_versions_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"notes": {
                  Row: {
                    "author_id": string | null,"collab_epoch": number,"content": NonNullable<Json>,"content_text": string,"created_at": string,"deleted_at": string | null,"folder_id": string | null,"id": string,"is_pinned": boolean,"last_edited_by": string | null,"resource_id": string | null,"search": unknown,"title": string,"updated_at": string,"version": number,"visibility": string,"workspace_id": string,"ydoc": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"collab_epoch"?: number,"content"?: NonNullable<Json>,"content_text"?: string,"created_at"?: string,"deleted_at"?: string | null,"folder_id"?: string | null,"id"?: string,"is_pinned"?: boolean,"last_edited_by"?: string | null,"resource_id"?: string | null,"search"?: never,"title"?: string,"updated_at"?: string,"version"?: number,"visibility"?: string,"workspace_id": string,"ydoc"?: string | null
                  }
                  Update: {
                    "author_id"?: string | null,"collab_epoch"?: number,"content"?: NonNullable<Json>,"content_text"?: string,"created_at"?: string,"deleted_at"?: string | null,"folder_id"?: string | null,"id"?: string,"is_pinned"?: boolean,"last_edited_by"?: string | null,"resource_id"?: string | null,"search"?: never,"title"?: string,"updated_at"?: string,"version"?: number,"visibility"?: string,"workspace_id"?: string,"ydoc"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_folder_id_fkey"
      columns: ["folder_id"]
isOneToOne: false
      referencedRelation: "folders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_last_edited_by_fkey"
      columns: ["last_edited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notes_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "actor_id": string | null,"body": string | null,"created_at": string,"dedupe_key": string | null,"id": string,"link": string | null,"read_at": string | null,"title": string,"type": string,"user_id": string,"workspace_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title": string,"type": string,"user_id": string,"workspace_id"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"body"?: string | null,"created_at"?: string,"dedupe_key"?: string | null,"id"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"type"?: string,"user_id"?: string,"workspace_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"pdf_annotations": {
                  Row: {
                    "author_id": string | null,"color": string,"created_at": string,"file_id": string,"id": string,"note": string | null,"page": number,"quote": string,"rects": NonNullable<Json>,"resource_id": string,"updated_at": string,"visibility": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"color"?: string,"created_at"?: string,"file_id": string,"id"?: string,"note"?: string | null,"page": number,"quote"?: string,"rects"?: NonNullable<Json>,"resource_id": string,"updated_at"?: string,"visibility"?: string,"workspace_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"color"?: string,"created_at"?: string,"file_id"?: string,"id"?: string,"note"?: string | null,"page"?: number,"quote"?: string,"rects"?: NonNullable<Json>,"resource_id"?: string,"updated_at"?: string,"visibility"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pdf_annotations_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pdf_annotations_file_id_fkey"
      columns: ["file_id"]
isOneToOne: false
      referencedRelation: "resource_files"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pdf_annotations_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pdf_annotations_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "ai_consent": boolean,"avatar_url": string | null,"bio": string | null,"created_at": string,"department": string | null,"email": string | null,"full_name": string,"id": string,"institution": string | null,"last_workspace_id": string | null,"locale": string,"notification_prefs": NonNullable<Json>,"onboarded_at": string | null,"research_interests": (string)[],"theme": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_consent"?: boolean,"avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"department"?: string | null,"email"?: string | null,"full_name"?: string,"id": string,"institution"?: string | null,"last_workspace_id"?: string | null,"locale"?: string,"notification_prefs"?: NonNullable<Json>,"onboarded_at"?: string | null,"research_interests"?: (string)[],"theme"?: string,"updated_at"?: string
                  }
                  Update: {
                    "ai_consent"?: boolean,"avatar_url"?: string | null,"bio"?: string | null,"created_at"?: string,"department"?: string | null,"email"?: string | null,"full_name"?: string,"id"?: string,"institution"?: string | null,"last_workspace_id"?: string | null,"locale"?: string,"notification_prefs"?: NonNullable<Json>,"onboarded_at"?: string | null,"research_interests"?: (string)[],"theme"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_last_workspace_fk"
      columns: ["last_workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"research_gaps": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"research_question_id": string | null,"resource_ids": (string)[],"status": string,"title": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"research_question_id"?: string | null,"resource_ids"?: (string)[],"status"?: string,"title": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"research_question_id"?: string | null,"resource_ids"?: (string)[],"status"?: string,"title"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "research_gaps_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "research_gaps_research_question_id_fkey"
      columns: ["research_question_id"]
isOneToOne: false
      referencedRelation: "research_questions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "research_gaps_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"research_questions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"id": string,"position": number,"question": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"position"?: number,"question": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"id"?: string,"position"?: number,"question"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "research_questions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "research_questions_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"resource_bookmarks": {
                  Row: {
                    "created_at": string,"resource_id": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"resource_id": string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"resource_id"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resource_bookmarks_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resource_bookmarks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resource_bookmarks_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"resource_files": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"mime_type": string | null,"resource_id": string,"sha256": string | null,"size_bytes": number,"storage_path": string,"uploaded_by": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"mime_type"?: string | null,"resource_id": string,"sha256"?: string | null,"size_bytes"?: number,"storage_path": string,"uploaded_by"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"mime_type"?: string | null,"resource_id"?: string,"sha256"?: string | null,"size_bytes"?: number,"storage_path"?: string,"uploaded_by"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resource_files_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resource_files_uploaded_by_fkey"
      columns: ["uploaded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resource_files_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"resource_tags": {
                  Row: {
                    "resource_id": string,"tag_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "resource_id": string,"tag_id": string,"workspace_id": string
                  }
                  Update: {
                    "resource_id"?: string,"tag_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "resource_tags_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resource_tags_tag_id_fkey"
      columns: ["tag_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resource_tags_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"resources": {
                  Row: {
                    "abstract": string | null,"archived_at": string | null,"authors": NonNullable<Json>,"collection_reason": string | null,"contributor_id": string | null,"created_at": string,"deleted_at": string | null,"deleted_by": string | null,"description": string | null,"doi": string | null,"doi_normalized": string | null,"folder_id": string | null,"id": string,"is_pinned": boolean,"issue": string | null,"journal": string | null,"key_findings": (string)[],"limitations": string | null,"metadata": NonNullable<Json>,"metadata_source": string,"methodology": string | null,"page_references": string | null,"pages": string | null,"publisher": string | null,"relevance": string | null,"research_question_id": string | null,"review_status": Database["public"]['Enums']["review_status"],"search": unknown,"summary": string | null,"title": string,"type": Database["public"]['Enums']["resource_type"],"updated_at": string,"url": string | null,"url_normalized": string | null,"volume": string | null,"workspace_id": string,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "abstract"?: string | null,"archived_at"?: string | null,"authors"?: NonNullable<Json>,"collection_reason"?: string | null,"contributor_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"description"?: string | null,"doi"?: string | null,"doi_normalized"?: string | null,"folder_id"?: string | null,"id"?: string,"is_pinned"?: boolean,"issue"?: string | null,"journal"?: string | null,"key_findings"?: (string)[],"limitations"?: string | null,"metadata"?: NonNullable<Json>,"metadata_source"?: string,"methodology"?: string | null,"page_references"?: string | null,"pages"?: string | null,"publisher"?: string | null,"relevance"?: string | null,"research_question_id"?: string | null,"review_status"?: Database["public"]['Enums']["review_status"],"search"?: never,"summary"?: string | null,"title": string,"type"?: Database["public"]['Enums']["resource_type"],"updated_at"?: string,"url"?: string | null,"url_normalized"?: string | null,"volume"?: string | null,"workspace_id": string,"year"?: number | null
                  }
                  Update: {
                    "abstract"?: string | null,"archived_at"?: string | null,"authors"?: NonNullable<Json>,"collection_reason"?: string | null,"contributor_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"deleted_by"?: string | null,"description"?: string | null,"doi"?: string | null,"doi_normalized"?: string | null,"folder_id"?: string | null,"id"?: string,"is_pinned"?: boolean,"issue"?: string | null,"journal"?: string | null,"key_findings"?: (string)[],"limitations"?: string | null,"metadata"?: NonNullable<Json>,"metadata_source"?: string,"methodology"?: string | null,"page_references"?: string | null,"pages"?: string | null,"publisher"?: string | null,"relevance"?: string | null,"research_question_id"?: string | null,"review_status"?: Database["public"]['Enums']["review_status"],"search"?: never,"summary"?: string | null,"title"?: string,"type"?: Database["public"]['Enums']["resource_type"],"updated_at"?: string,"url"?: string | null,"url_normalized"?: string | null,"volume"?: string | null,"workspace_id"?: string,"year"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "resources_contributor_id_fkey"
      columns: ["contributor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resources_deleted_by_fkey"
      columns: ["deleted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resources_folder_id_fkey"
      columns: ["folder_id"]
isOneToOne: false
      referencedRelation: "folders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resources_research_question_id_fkey"
      columns: ["research_question_id"]
isOneToOne: false
      referencedRelation: "research_questions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resources_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "action": Database["public"]['Enums']["review_action"],"actor_id": string | null,"checks": NonNullable<Json>,"comment": string | null,"created_at": string,"from_status": string | null,"id": string,"target_id": string,"target_type": string,"to_status": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["review_action"],"actor_id"?: string | null,"checks"?: NonNullable<Json>,"comment"?: string | null,"created_at"?: string,"from_status"?: string | null,"id"?: string,"target_id": string,"target_type": string,"to_status"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["review_action"],"actor_id"?: string | null,"checks"?: NonNullable<Json>,"comment"?: string | null,"created_at"?: string,"from_status"?: string | null,"id"?: string,"target_id"?: string,"target_type"?: string,"to_status"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reviews_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"tags": {
                  Row: {
                    "color": string,"created_at": string,"id": string,"name": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"id"?: string,"name": string,"workspace_id": string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"id"?: string,"name"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tags_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"task_assignees": {
                  Row: {
                    "assigned_at": string,"assigned_by": string | null,"task_id": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"task_id": string,"user_id": string,"workspace_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"task_id"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_assignees_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignees_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignees_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignees_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"task_checklist_items": {
                  Row: {
                    "created_at": string,"done": boolean,"id": string,"label": string,"position": number,"task_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"label": string,"position"?: number,"task_id": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"done"?: boolean,"id"?: string,"label"?: string,"position"?: number,"task_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_checklist_items_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_checklist_items_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"task_dependencies": {
                  Row: {
                    "depends_on_id": string,"task_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "depends_on_id": string,"task_id": string,"workspace_id": string
                  }
                  Update: {
                    "depends_on_id"?: string,"task_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_dependencies_depends_on_id_fkey"
      columns: ["depends_on_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_dependencies_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_dependencies_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"task_resources": {
                  Row: {
                    "resource_id": string,"task_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "resource_id": string,"task_id": string,"workspace_id": string
                  }
                  Update: {
                    "resource_id"?: string,"task_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_resources_resource_id_fkey"
      columns: ["resource_id"]
isOneToOne: false
      referencedRelation: "resources"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_resources_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_resources_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"completed_at": string | null,"completion_evidence": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_date": string | null,"id": string,"milestone_id": string | null,"parent_id": string | null,"position": number,"priority": Database["public"]['Enums']["task_priority"],"requires_approval": boolean,"research_question_id": string | null,"search": unknown,"start_date": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"completed_at"?: string | null,"completion_evidence"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"milestone_id"?: string | null,"parent_id"?: string | null,"position"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"requires_approval"?: boolean,"research_question_id"?: string | null,"search"?: never,"start_date"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"completed_at"?: string | null,"completion_evidence"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"milestone_id"?: string | null,"parent_id"?: string | null,"position"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"requires_approval"?: boolean,"research_question_id"?: string | null,"search"?: never,"start_date"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_milestone_id_fkey"
      columns: ["milestone_id"]
isOneToOne: false
      referencedRelation: "milestones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_research_question_id_fkey"
      columns: ["research_question_id"]
isOneToOne: false
      referencedRelation: "research_questions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"workspace_members": {
                  Row: {
                    "invited_by": string | null,"joined_at": string,"role": Database["public"]['Enums']["workspace_role"],"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "invited_by"?: string | null,"joined_at"?: string,"role"?: Database["public"]['Enums']["workspace_role"],"user_id": string,"workspace_id": string
                  }
                  Update: {
                    "invited_by"?: string | null,"joined_at"?: string,"role"?: Database["public"]['Enums']["workspace_role"],"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workspace_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workspace_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workspace_members_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"workspaces": {
                  Row: {
                    "allow_self_review": boolean,"archived_at": string | null,"category": string | null,"color": string,"created_at": string,"created_by": string | null,"deadline": string | null,"description": string | null,"icon": string,"id": string,"institution": string | null,"name": string,"objectives": string | null,"owner_id": string,"start_date": string | null,"supervisor_name": string | null,"tags": (string)[],"type": Database["public"]['Enums']["workspace_type"],"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_self_review"?: boolean,"archived_at"?: string | null,"category"?: string | null,"color"?: string,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"icon"?: string,"id"?: string,"institution"?: string | null,"name": string,"objectives"?: string | null,"owner_id": string,"start_date"?: string | null,"supervisor_name"?: string | null,"tags"?: (string)[],"type"?: Database["public"]['Enums']["workspace_type"],"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "allow_self_review"?: boolean,"archived_at"?: string | null,"category"?: string | null,"color"?: string,"created_at"?: string,"created_by"?: string | null,"deadline"?: string | null,"description"?: string | null,"icon"?: string,"id"?: string,"institution"?: string | null,"name"?: string,"objectives"?: string | null,"owner_id"?: string,"start_date"?: string | null,"supervisor_name"?: string | null,"tags"?: (string)[],"type"?: Database["public"]['Enums']["workspace_type"],"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "workspaces_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "workspaces_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"activity_by_week":
{ Args: { "p_user"?: string,"p_weeks"?: number,"p_workspace": string }; Returns: {
              "findings": number,"notes": number,"resources": number,"reviews": number,"tasks_completed": number,"week": string
            }[]
                           },
"create_invitation":
{ Args: { "p_days"?: number,"p_email": string,"p_role": Database["public"]['Enums']["workspace_role"],"p_workspace": string }; Returns: string
                           },
"decline_invitation":
{ Args: { "p_token": string }; Returns: undefined
                           },
"get_invitation":
{ Args: { "p_token": string }; Returns: {
              "email": string,"expires_at": string,"inviter_name": string,"role": Database["public"]['Enums']["workspace_role"],"status": string,"workspace_id": string,"workspace_name": string
            }[]
                           },
"member_contributions":
{ Args: { "p_from"?: string,"p_to"?: string,"p_workspace": string }; Returns: {
              "comments": number,"email": string,"feedback_given": number,"findings_submitted": number,"findings_verified": number,"full_name": string,"joined_at": string,"last_activity": string,"notes_created": number,"pending_assignments": number,"resource_types": Json,"resources_collected": number,"reviews_completed": number,"role": Database["public"]['Enums']["workspace_role"],"tasks_completed": number,"user_id": string
            }[]
                           },
"my_invitations":
{ Args: Record<PropertyKey, never>; Returns: {
              "expires_at": string,"id": string,"inviter_name": string,"role": Database["public"]['Enums']["workspace_role"],"workspace_id": string,"workspace_name": string
            }[]
                           },
"remove_member":
{ Args: { "p_user": string,"p_workspace": string }; Returns: undefined
                           },
"request_review":
{ Args: { "p_id": string,"p_note"?: string,"p_type": string }; Returns: string
                           },
"respond_to_invitation":
{ Args: { "p_accept": boolean,"p_id": string }; Returns: string
                           },
"restore_note_version":
{ Args: { "p_version": string }; Returns: number
                           },
"search_workspace":
{ Args: { "p_contributor"?: string,"p_limit"?: number,"p_query": string,"p_types"?: (string)[],"p_workspace": string }; Returns: {
              "actor_id": string,"created_at": string,"id": string,"kind": string,"parent_id": string,"rank": number,"snippet": string,"title": string
            }[]
                           },
"set_member_role":
{ Args: { "p_role": Database["public"]['Enums']["workspace_role"],"p_user": string,"p_workspace": string }; Returns: undefined
                           },
"submit_review":
{ Args: { "p_action": Database["public"]['Enums']["review_action"],"p_checks"?: Json,"p_comment"?: string,"p_id": string,"p_type": string }; Returns: string
                           },
"transfer_ownership":
{ Args: { "p_new_owner": string,"p_workspace": string }; Returns: undefined
                           },
"workspace_overview":
{ Args: { "p_workspace": string }; Returns: Json
                           },
"workspace_progress":
{ Args: { "p_workspace": string }; Returns: {
              "method": string,"progress": number
            }[]
                           }
          }
          Enums: {
            "confidence_level": "low"|"medium"|"high","finding_status": "draft"|"submitted"|"in_review"|"changes_requested"|"verified"|"rejected","resource_type": "paper"|"pdf"|"journal_article"|"website"|"book"|"report"|"dataset"|"spreadsheet"|"document"|"image"|"video"|"audio"|"code"|"note"|"other","review_action": "requested"|"started"|"approved"|"changes_requested"|"rejected"|"comment","review_status": "collected"|"pending_review"|"under_review"|"verified"|"changes_requested"|"rejected","screening_status": "pending"|"included"|"excluded","task_priority": "low"|"medium"|"high"|"urgent","task_status": "todo"|"in_progress"|"in_review"|"completed","workspace_role": "owner"|"team_leader"|"researcher"|"supervisor"|"viewer","workspace_type": "thesis"|"academic"|"group_assignment"|"market"|"case_study"|"personal"|"custom"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "confidence_level": ["low", "medium", "high"],"finding_status": ["draft", "submitted", "in_review", "changes_requested", "verified", "rejected"],"resource_type": ["paper", "pdf", "journal_article", "website", "book", "report", "dataset", "spreadsheet", "document", "image", "video", "audio", "code", "note", "other"],"review_action": ["requested", "started", "approved", "changes_requested", "rejected", "comment"],"review_status": ["collected", "pending_review", "under_review", "verified", "changes_requested", "rejected"],"screening_status": ["pending", "included", "excluded"],"task_priority": ["low", "medium", "high", "urgent"],"task_status": ["todo", "in_progress", "in_review", "completed"],"workspace_role": ["owner", "team_leader", "researcher", "supervisor", "viewer"],"workspace_type": ["thesis", "academic", "group_assignment", "market", "case_study", "personal", "custom"]
          }
        }
} as const
