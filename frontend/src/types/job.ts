export interface JobDescriptionItem {
  id: number;
  user_id: number;
  job_title: string;
  company_name: string;
  description: string;
  location: string;
  employment_type: string;
  experience_level: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface JobDescriptionPayload {
  job_title: string;
  company_name: string;
  description: string;
  location?: string;
  employment_type?: string;
  experience_level?: string;
}

export interface JobMutationResponse {
  message: string;
  job: JobDescriptionItem;
}

export interface ListJobsResponse {
  jobs: JobDescriptionItem[];
}

export interface GetJobResponse {
  job: JobDescriptionItem;
}
