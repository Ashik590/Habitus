"""Offline checks for bounded retries and audio-only Gemini evaluation."""
import asyncio
import json
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from google import genai
import httpx

from app.services import gemini_evaluation as evaluation


REAL_CLIENT = genai.Client
VALID_EVALUATION = {
    "recognized_translation": "I go to school.",
    "is_valid_response": True,
    "accuracy_score": 100,
    "grammar_score": 100,
    "naturalness_score": 100,
    "fluency_score": 90,
    "feedback": [],
    "recommended_translations": ["I go to school."],
}


class GeminiRetryTests(unittest.TestCase):
    def call_with_transport(self, handler, *, stage="transcription"):
        """Exercise the real SDK retry policy with an in-memory HTTP transport."""
        def create_client(**kwargs):
            options = kwargs["http_options"].model_copy(update={
                "httpx_async_client": httpx.AsyncClient(transport=httpx.MockTransport(handler)),
                "retry_options": kwargs["http_options"].retry_options.model_copy(update={
                    "initial_delay": 0,
                    "max_delay": 0,
                }),
            })
            return REAL_CLIENT(
                api_key=kwargs["api_key"],
                vertexai=False,
                http_options=options,
            )

        with (
            patch.object(evaluation.settings, "gemini_api_key", "offline-test-key"),
            patch.object(evaluation.settings, "gemini_model_step_1", "step-1-test-model"),
            patch.object(evaluation.settings, "gemini_model_step_2", "step-2-test-model"),
            patch.object(evaluation.settings, "gemini_thinking_level_step_1", "LOW"),
            patch.object(evaluation.settings, "gemini_thinking_level_step_2", "MEDIUM"),
            patch.object(evaluation.genai, "Client", side_effect=create_client),
        ):
            return asyncio.run(evaluation._generate_evaluation(
                "Evaluate this recording.",
                response_schema=(
                    evaluation.GeminiTranslationAssessment if stage == "reference_scoring"
                    else evaluation.GeminiAudioAssessment
                ),
                stage=stage,
            ))

    def test_permanent_and_rate_limit_errors_are_not_retried(self):
        for code in (400, 401, 403, 404, 422, 429):
            with self.subTest(status_code=code):
                requests = []

                def handler(request):
                    requests.append(request)
                    return httpx.Response(code, json={
                        "error": {"code": code, "message": "Simulated provider error"},
                    })

                with (
                    self.assertLogs(evaluation.logger, level="ERROR"),
                    self.assertRaises(evaluation.EvaluationServiceError) as failure,
                ):
                    self.call_with_transport(handler)

                if code == 429:
                    self.assertIn("usage limit", str(failure.exception))
                else:
                    self.assertIn("temporarily unavailable", str(failure.exception))
                self.assertEqual(failure.exception.status_code, 503)
                self.assertEqual(len(requests), 1)

    def test_network_timeout_is_retried_only_once(self):
        requests = []

        def handler(request):
            requests.append(request)
            raise httpx.ReadTimeout("Simulated timeout", request=request)

        with (
            self.assertLogs(evaluation.logger, level="ERROR"),
            self.assertRaises(evaluation.EvaluationServiceError) as failure,
        ):
            self.call_with_transport(handler)

        self.assertIn("too long to respond", str(failure.exception))
        self.assertEqual(len(requests), 2)

    def test_temporary_errors_are_retried_only_once(self):
        for code in (408, 500, 502, 503, 504):
            with self.subTest(status_code=code):
                requests = []

                def handler(request):
                    requests.append(request)
                    return httpx.Response(code, json={
                        "error": {"code": code, "message": "Temporary failure"},
                    })

                with (
                    self.assertLogs(evaluation.logger, level="ERROR"),
                    self.assertRaises(evaluation.EvaluationServiceError) as failure,
                ):
                    self.call_with_transport(handler)

                if code == 503:
                    self.assertIn("temporarily busy", str(failure.exception))
                elif code in (408, 504):
                    self.assertIn("too long to respond", str(failure.exception))
                else:
                    self.assertIn("temporarily unavailable", str(failure.exception))
                self.assertEqual(failure.exception.status_code, 503)
                self.assertEqual(len(requests), 2)

    def test_retry_can_recover_after_a_gateway_timeout(self):
        requests = []

        def handler(request):
            requests.append(request)
            if len(requests) == 1:
                return httpx.Response(504, json={
                    "error": {"code": 504, "message": "Deadline exceeded"},
                })
            return httpx.Response(200, json={
                "candidates": [{
                    "content": {
                        "role": "model",
                        "parts": [{"text": json.dumps(VALID_EVALUATION)}],
                    },
                    "finishReason": "STOP",
                }],
            })

        response = self.call_with_transport(handler)
        self.assertEqual(json.loads(response.text), VALID_EVALUATION)
        self.assertEqual(len(requests), 2)

    def test_success_returns_response_after_one_request(self):
        for stage, thinking_level, model in (
            ("transcription", "LOW", "step-1-test-model"),
            ("reference_scoring", "MEDIUM", "step-2-test-model"),
        ):
            with self.subTest(stage=stage):
                requests = []

                def handler(request):
                    requests.append(request)
                    return httpx.Response(200, json={
                        "candidates": [{
                            "content": {
                                "role": "model",
                                "parts": [{"text": json.dumps(VALID_EVALUATION)}],
                            },
                            "finishReason": "STOP",
                        }],
                    })

                response = self.call_with_transport(handler, stage=stage)
                self.assertEqual(json.loads(response.text), VALID_EVALUATION)
                self.assertEqual(len(requests), 1)
                self.assertIn(f"/models/{model}:generateContent", requests[0].url.path)
                config = json.loads(requests[0].content)["generationConfig"]
                # The SDK leaves the nested ThinkingConfig fields in snake_case.
                self.assertEqual(config["thinkingConfig"]["thinking_level"], thinking_level)

    def test_missing_key_does_not_call_provider(self):
        with (
            patch.object(evaluation.settings, "gemini_api_key", None),
            patch.object(evaluation.genai, "Client") as client,
            self.assertLogs(evaluation.logger, level="ERROR"),
            self.assertRaises(evaluation.EvaluationServiceError),
        ):
            asyncio.run(evaluation._generate_evaluation(
                "Evaluate this recording.",
                response_schema=evaluation.GeminiAudioAssessment,
                stage="transcription",
            ))
        client.assert_not_called()


class GeminiAudioEvaluationTests(unittest.TestCase):
    def setUp(self):
        self.exercise = SimpleNamespace(
            exercise_id=1,
            source_language=SimpleNamespace(name="Bengali"),
            target_language=SimpleNamespace(name="English"),
            source_text="আমি স্কুলে যাই।",
            preferred_solutions=["I go to school."],
            level="A1",
        )

    def test_evaluation_deadline_cancels_an_inflight_request(self):
        for blocked_stage in ("transcription", "reference_scoring"):
            with self.subTest(stage=blocked_stage):
                cancelled = False

                async def wait_for_provider(**kwargs):
                    nonlocal cancelled
                    if kwargs["stage"] != blocked_stage:
                        return SimpleNamespace(text=json.dumps({
                            "recognized_translation": "I go to school.",
                            "speech_status": "target_language",
                            "fluency_score": 90,
                        }))
                    try:
                        await asyncio.Future()
                    except asyncio.CancelledError:
                        cancelled = True
                        raise

                with (
                    patch.object(evaluation.settings, "gemini_api_key", "offline-test-key"),
                    patch.object(evaluation.settings, "gemini_evaluation_timeout_seconds", 0.01),
                    patch.object(evaluation, "_generate_evaluation", side_effect=wait_for_provider) as generate,
                    self.assertRaises(evaluation.EvaluationServiceError) as failure,
                ):
                    asyncio.run(evaluation.evaluate_audio(self.exercise, b"recording", "audio/webm", "en"))

                self.assertTrue(cancelled)
                self.assertEqual(failure.exception.status_code, 504)
                self.assertEqual(generate.await_args.kwargs["stage"], blocked_stage)

    def test_two_step_evaluation_separates_audio_and_reference_scoring(self):
        self.exercise.preferred_solutions = ["I go to school.", "I attend school."]
        transcript = "I goes to school."
        responses = [
            {"recognized_translation": transcript, "speech_status": "target_language", "fluency_score": 90},
            {
                "is_valid_response": True,
                "accuracy_score": 100,
                "grammar_score": 70,
                "naturalness_score": 85,
                "feedback": ["Use 'go' with 'I'."],
            },
        ]

        with (
            patch.object(evaluation.settings, "gemini_api_key", "offline-test-key"),
            patch.object(
                evaluation,
                "_generate_evaluation",
                side_effect=[SimpleNamespace(text=json.dumps(item)) for item in responses],
            ) as generate,
        ):
            result = asyncio.run(evaluation.evaluate_audio(self.exercise, b"recording", "audio/webm", "en"))

        audio_call, scoring_call = [call.kwargs for call in generate.await_args_list]
        self.assertIs(audio_call["response_schema"], evaluation.GeminiAudioAssessment)
        self.assertIs(scoring_call["response_schema"], evaluation.GeminiTranslationAssessment)
        audio_part, transcription_prompt = audio_call["contents"]
        self.assertEqual(audio_part.inline_data.data, b"recording")
        self.assertIn("English", transcription_prompt)
        scoring_prompt = scoring_call["contents"]
        self.assertIsInstance(scoring_prompt, str)
        self.assertIn(transcript, scoring_prompt)
        for solution in self.exercise.preferred_solutions:
            self.assertNotIn(solution, transcription_prompt)
            self.assertIn(solution, scoring_prompt)
        self.assertNotIn(self.exercise.source_text, transcription_prompt)
        scoring_input = json.loads(scoring_prompt.rsplit("\n\n", maxsplit=1)[1])
        self.assertEqual(scoring_input, {
            "source_language": "Bengali",
            "target_language": "English",
            "exercise_prompt": self.exercise.source_text,
            "transcript": transcript,
            "preferred_solutions": self.exercise.preferred_solutions,
        })
        self.assertEqual(result.recognized_translation, transcript)
        self.assertEqual(result.fluency_score, 90)
        self.assertEqual(result.grammar_score, 70)
        self.assertEqual(result.feedback, responses[1]["feedback"])

    def test_wrong_language_discards_transcript_and_skips_reference_scoring(self):
        self.exercise.preferred_solutions = ["I go to school."]
        transcript = self.exercise.source_text
        audio_response = SimpleNamespace(text=json.dumps({
            "recognized_translation": transcript,
            "speech_status": "wrong_language",
            "fluency_score": 90,
        }))
        with (
            patch.object(evaluation.settings, "gemini_api_key", "offline-test-key"),
            patch.object(evaluation, "_generate_evaluation", return_value=audio_response) as generate,
        ):
            result = asyncio.run(evaluation.evaluate_audio(self.exercise, b"recording", "audio/webm", "en"))

        generate.assert_awaited_once()
        self.assertFalse(result.is_valid_response)
        self.assertEqual(result.recognized_translation, "")
        self.assertEqual(result.fluency_score, 0)
        self.assertEqual(result.feedback, ["The response was not spoken in English."])

    def evaluate_recording(self, response=VALID_EVALUATION, *, mime_type="audio/webm"):
        transcript = response["recognized_translation"]
        has_speech = bool(transcript.strip())
        audio_result = {
            "recognized_translation": transcript,
            "speech_status": "target_language" if has_speech else "unintelligible",
            "fluency_score": response["fluency_score"],
        }
        scoring_result = {
            field: response[field]
            for field in ("is_valid_response", "accuracy_score", "grammar_score", "naturalness_score", "feedback")
        }
        with (
            patch.object(evaluation.settings, "gemini_api_key", "offline-test-key"),
            patch.object(
                evaluation, "_normalize_audio", return_value=(b"wav audio", "audio/wav", "wav"),
            ) as normalize,
            patch.object(evaluation, "_generate_evaluation", side_effect=[
                SimpleNamespace(text=json.dumps(audio_result)),
                SimpleNamespace(text=json.dumps(scoring_result)),
            ]) as generate,
        ):
            result = asyncio.run(evaluation.evaluate_audio(
                self.exercise, b"recording", mime_type, "en",
            ))
        self.assertEqual(generate.await_count, 2 if has_speech else 1)
        contents = generate.await_args_list[0].kwargs["contents"]
        self.assertEqual(len(contents), 2)
        audio = contents[0].inline_data
        if mime_type == "audio/webm":
            normalize.assert_not_called()
            self.assertEqual((audio.data, audio.mime_type), (b"recording", "audio/webm"))
        else:
            normalize.assert_called_once_with(b"recording", mime_type)
            self.assertEqual((audio.data, audio.mime_type), (b"wav audio", "audio/wav"))
        return result

    def test_mp4_recordings_are_normalized_to_wav(self):
        self.evaluate_recording(mime_type="audio/mp4")

    def test_feedback_can_include_more_than_five_issues(self):
        feedback = [f"Issue {number}" for number in range(1, 7)]
        response = {**VALID_EVALUATION, "feedback": feedback}

        result = self.evaluate_recording(response)

        self.assertEqual(result.feedback, feedback)

    def test_unrelated_speech_returned_by_gemini_is_not_replaced(self):
        response = {
            **VALID_EVALUATION,
            "recognized_translation": "Bananas are yellow.",
            "is_valid_response": False,
            "accuracy_score": 0,
            "grammar_score": 0,
            "naturalness_score": 0,
            "fluency_score": 0,
            "feedback": ["The response is unrelated to the assigned sentence."],
        }
        result = self.evaluate_recording(response)
        self.assertFalse(result.is_valid_response)
        self.assertEqual(result.recognized_translation, "Bananas are yellow.")
        self.assertEqual(result.accuracy_score, 0)

    def test_silence_can_return_invalid_without_a_local_model(self):
        response = {
            **VALID_EVALUATION,
            "recognized_translation": "",
            "is_valid_response": False,
            "accuracy_score": 0,
            "grammar_score": 0,
            "naturalness_score": 0,
            "fluency_score": 0,
            "feedback": ["No intelligible speech was detected."],
        }
        result = self.evaluate_recording(response)
        self.assertFalse(result.is_valid_response)
        self.assertEqual(result.fluency_score, 0)

    def test_empty_recognition_cannot_receive_positive_scores(self):
        for recognized in ("", "   ", "\t\n"):
            with self.subTest(recognized=recognized):
                # Simulate a contradictory model response: no words but valid
                # and perfect scores. Validation must block positive scores.
                response = {
                    **VALID_EVALUATION,
                    "recognized_translation": recognized,
                    "is_valid_response": True,
                    "accuracy_score": 100,
                    "grammar_score": 100,
                    "naturalness_score": 100,
                    "fluency_score": 100,
                }
                result = self.evaluate_recording(response)
                self.assertEqual(result.recognized_translation, "")
                self.assertFalse(result.is_valid_response)
                for dimension in ("accuracy", "grammar", "naturalness", "fluency"):
                    self.assertEqual(getattr(result, f"{dimension}_score"), 0)

    def test_invalid_speech_cannot_keep_positive_scores(self):
        response = {
            **VALID_EVALUATION,
            "recognized_translation": "Bananas are yellow.",
            "is_valid_response": False,
        }
        result = self.evaluate_recording(response)
        self.assertEqual(result.recognized_translation, "Bananas are yellow.")
        for dimension in ("accuracy", "grammar", "naturalness", "fluency"):
            self.assertEqual(getattr(result, f"{dimension}_score"), 0)

    def test_audible_grammar_errors_are_preserved(self):
        response = {
            **VALID_EVALUATION,
            "recognized_translation": "I goes to school.",
            "grammar_score": 40,
        }
        result = self.evaluate_recording(response)
        self.assertTrue(result.is_valid_response)
        self.assertEqual(result.recognized_translation, "I goes to school.")
        self.assertEqual(result.grammar_score, 40)


if __name__ == "__main__":
    unittest.main()
