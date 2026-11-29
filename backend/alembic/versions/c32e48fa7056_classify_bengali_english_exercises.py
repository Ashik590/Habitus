"""Add four topics and classify the reviewed Bengali-to-English catalog."""

from alembic import op


revision = "c32e48fa7056"
down_revision = "b21d37e96f45"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        INSERT INTO topics (slug, name)
        VALUES
            ('shopping-consumer-choices', 'Shopping & Consumer Choices'),
            ('education-research', 'Education & Research'),
            ('technology-media', 'Technology & Media'),
            ('society-public-policy', 'Society & Public Policy')
        ON CONFLICT (slug) DO NOTHING
    """)

    # Match the reviewed CSV's ID, level, and exact source text. Exercise 77
    # already belongs in Others and needs no update.
    op.execute("""
        WITH reviewed(exercise_id, level, source_fingerprint, topic_slug) AS (
            VALUES
                (1, 'A1', '1c44b510d1696670365ca7a00f5ccd62', 'education-research'),
                (2, 'A2', 'ca191995214056f144952904b054b571', 'shopping-consumer-choices'),
                (3, 'A1', '91fd583f0f78f4bbe0cf622a7ff70d23', 'everyday-conversations'),
                (4, 'A1', '4a73dca69c5d41b521df0f82e2bec930', 'everyday-conversations'),
                (5, 'A1', '7ae85349a3311cb77f08c24bf7d7570e', 'everyday-conversations'),
                (6, 'A1', 'dd75e3902f6b58f6df1259d17677c531', 'storytelling'),
                (7, 'A1', 'cdd495e8358f43eea3d97031733504d0', 'instructions-commands'),
                (8, 'A2', '32791b8d5446882d42bfbc7f6e3184eb', 'everyday-conversations'),
                (9, 'A2', '22e5e0d6e58fe8fe77419acbf361cf98', 'everyday-conversations'),
                (10, 'A2', 'e074748e15d6a493d2553ce16c9b5816', 'conditional-hypothetical'),
                (11, 'A2', '6f5ce24baf1d0d43647d2ceaa4b8ef6e', 'travel'),
                (12, 'A2', '125ee4d9265b80680fb8e7065c09f1d9', 'shopping-consumer-choices'),
                (13, 'B1', '7e47297d4a2ef9a067888bb43ae8b665', 'work-business'),
                (14, 'B1', '871418eee8f51d48e35d5cae2d468534', 'storytelling'),
                (15, 'B1', '5fa30471f5c24b90b3ed7a5ab30b5c5d', 'conditional-hypothetical'),
                (16, 'B1', '28a3338b1a588970850c8849fc286feb', 'education-research'),
                (17, 'B1', '1f998c39ec1afcf7f9f8fe1abba77468', 'motivational'),
                (18, 'B2', 'b1175382bb8c93585c933e288589ae28', 'technology-media'),
                (19, 'B2', 'a04fb4db61f7bd2d0fd5600cce496581', 'conditional-hypothetical'),
                (20, 'B2', '499298142eed318fc38b23ee4b0d358c', 'storytelling'),
                (21, 'B2', '294343cf025618e6018ed8963d4769fd', 'philosophical'),
                (22, 'B2', 'c710eee9ad1d2d2a82ab51f07f4c5b8f', 'psychological'),
                (23, 'C1', '0f163c49b445f0f60ce89a9b1c87dda1', 'debate-reasoning'),
                (24, 'C1', '22f7f47a10d9c78f3617c686882d8e09', 'work-business'),
                (25, 'C1', '5f676a39a7dcea3632b4dedc9c0a8a6c', 'society-public-policy'),
                (26, 'C1', '534ebf505562433b5019bc36805a9a8f', 'society-public-policy'),
                (27, 'C1', '51bfe35753783017c5e9fa533c2b1c25', 'debate-reasoning'),
                (35, 'C2', '77cf8ca119e4f364c397fd6fd45193bc', 'philosophical'),
                (36, 'C2', '550f6fa41aab0454d4e809df3ec9bd96', 'philosophical'),
                (37, 'C2', '9648ea1f1c9dfc3bedcaa4c871ded88c', 'historical'),
                (38, 'C2', '0e4c4f7102a3aedf696413381a9aa154', 'society-public-policy'),
                (39, 'C2', 'f5b0c474ffacb123e968977e03eda474', 'philosophical'),
                (40, 'A1', '28abe1e4d74fe2092b893a380eaf7c34', 'everyday-conversations'),
                (41, 'A1', 'cf78ea54cd23b34175f4dfe4103be035', 'education-research'),
                (42, 'A1', 'd53bca98f5b52e2b62385d884cd57407', 'travel'),
                (43, 'A1', '99064638381b7e23be3b330ca583846e', 'everyday-conversations'),
                (44, 'A1', '86d3790b2896efed8457af21967550a9', 'shopping-consumer-choices'),
                (45, 'A2', 'b8d29d917e1432dee7d4083c6ce98881', 'education-research'),
                (46, 'A2', 'd0728d98ffe2678e71038369b65c9c5b', 'conditional-hypothetical'),
                (47, 'A2', 'f0354cb62d6ddfb39db64e6184058ac0', 'storytelling'),
                (48, 'A2', '22abf33c62295478d9fdbc74c672f85a', 'conditional-hypothetical'),
                (49, 'A2', '2f3d2ac88d11a52418bb9e9320683020', 'storytelling'),
                (50, 'B1', '7d723b887b4e02d552ad111496e63562', 'storytelling'),
                (51, 'B1', '8d3baf77925d80b04d036e044500e6f6', 'motivational'),
                (52, 'B1', '2dd994de3a8e965a094263cbb04a93fb', 'conditional-hypothetical'),
                (53, 'B1', 'cf586be834eb6f2e2d6bc5628aa8ec3e', 'work-business'),
                (54, 'B1', 'c7ca1bef3cf00f6350cb591d6cbb9205', 'debate-reasoning'),
                (55, 'B2', 'e86e5c27535960437ec7f21202b64194', 'technology-media'),
                (56, 'B2', '673cf38f39c39f1a15085d329c0fd730', 'work-business'),
                (57, 'B2', '46b2cccb7bb509767c9be99567e911d3', 'technology-media'),
                (58, 'B2', 'dc63c2d66d38776624c084423072c8c2', 'motivational'),
                (59, 'B2', '7dce49dd1243e321b78a7ca2b5b9929e', 'work-business'),
                (60, 'C1', 'a04156523f7eb0d63dd494a7fbe688c4', 'debate-reasoning'),
                (61, 'C1', '497c6e6c39a085d0ddb5cc16989ebe88', 'society-public-policy'),
                (62, 'C1', '595eb4d027399710e40eb6d0e6c1cbdb', 'psychological'),
                (63, 'C1', '7b020a1bff080371745e99ac24ad118f', 'society-public-policy'),
                (64, 'C1', '55daccd1a6397e4b6e6a997602201771', 'psychological'),
                (65, 'C2', '19eada1f8a43a48521c68d3718d219ad', 'society-public-policy'),
                (66, 'C2', '5224bd33f39ec9c57ca61ed27de4da8b', 'society-public-policy'),
                (67, 'C2', 'b2f8a6693b6cbe55cd11d784b180af7e', 'philosophical'),
                (68, 'C2', 'ba37e021fdc83ad13ddf2f5a10305407', 'debate-reasoning'),
                (69, 'C2', 'a11509adf372a474d183f34442e260cd', 'philosophical'),
                (70, 'A1', '7cd5349a7c10e370c52421935811a9a1', 'everyday-conversations'),
                (71, 'A1', '36b4e42d12b9932122de3d58ce1bb278', 'everyday-conversations'),
                (72, 'A1', '18ae0fd4fe352172cf955e228877f61c', 'everyday-conversations'),
                (73, 'A1', 'bde4bbecb7c275a305840fc5a697dde7', 'education-research'),
                (74, 'A1', 'a8f8238cf61813b679ea40f6ee388b15', 'instructions-commands'),
                (75, 'A2', 'd7b4d44210fa60935366b5e93e613e6c', 'everyday-conversations'),
                (76, 'A2', '7c5364f6531def7d08f7f05fdb055ff1', 'restaurants-cafes'),
                (78, 'A2', '4fee5316afa46507cb627d7c19c8c0a3', 'shopping-consumer-choices'),
                (79, 'A2', '633c36441200cbd9ca475482bf3d7b2e', 'conditional-hypothetical'),
                (80, 'B1', '030870a8f7fcfb551070907b92f909f6', 'storytelling'),
                (81, 'B1', '7b1972b38211180def611861d8d0624c', 'psychological'),
                (82, 'B1', 'bbe898b325d021df93553d50593279da', 'psychological'),
                (83, 'B1', '55723244885b0deb4a91c4a839280869', 'motivational'),
                (84, 'B1', '0439fdfbd1c686299a2488d9b4404e31', 'storytelling'),
                (85, 'B2', 'c037127427475f03b8e454141034285d', 'work-business'),
                (86, 'B2', 'aa92fa2bd670ab203078406bfc365b47', 'society-public-policy'),
                (87, 'B2', '9148573a4d3ce738d4028627dc1a047b', 'work-business'),
                (88, 'B2', '32193ea190ca55530645a10100afff5b', 'technology-media'),
                (89, 'B2', '93bea6f4381ae23a64709ba39022c480', 'debate-reasoning'),
                (90, 'C1', 'a8c7b8ff887b792a36bab7776d2c8100', 'debate-reasoning'),
                (91, 'C1', 'f6b4b47a90a11e6579c47dcb5632d98d', 'debate-reasoning'),
                (92, 'C1', '5cb2b1dd840d4e510dc73e72f7810dc6', 'debate-reasoning'),
                (93, 'C1', '66e5a29124380a264e292c51625eb252', 'work-business'),
                (94, 'C1', '2db17fe20f0b5f9bcdb24952f82a0be5', 'education-research'),
                (95, 'C2', '03e291cc43b8992c950c614e0efc53eb', 'society-public-policy'),
                (96, 'C2', '7bcb865902d5094a17234277c99367b4', 'psychological'),
                (97, 'C2', 'd1a5f241b210f89771f3f3ef0b768bd8', 'society-public-policy'),
                (98, 'C2', '77848c98b0b2af93991f10c1262e5b4f', 'debate-reasoning'),
                (99, 'C2', '24acb3fa3eed2dabc6be6fb63bf7fb4b', 'society-public-policy'),
                (100, 'A1', 'b05f997774104b0ef70ca75911c367ea', 'everyday-conversations'),
                (101, 'A1', '8e1cf1d1228a17cb7ef9e0082b68a17e', 'everyday-conversations'),
                (102, 'A1', '7b7eb7a9d83f8b8ea2abcbfd74beaaf9', 'everyday-conversations'),
                (103, 'A1', 'e98c97c9e0cf45d5083bdd8f2873311a', 'questioning'),
                (104, 'A1', 'c94e610f4ec8f1d15d609d9ca93d0d73', 'everyday-conversations'),
                (105, 'A2', '70d058ec28f593464b0b4ba01128cbca', 'everyday-conversations'),
                (106, 'A2', '9ae07254d7eadf4126ef2143405d9848', 'storytelling'),
                (107, 'A2', '5f10165aa9b4205821a31c329b1b1a1b', 'instructions-commands'),
                (108, 'A2', 'cbcd7bc7f53a694b0833bbcf0805df3d', 'conditional-hypothetical'),
                (109, 'A2', 'cb11438dfb7e72044ab8f5ba0cba6aea', 'storytelling'),
                (110, 'B1', '38db68baed4ce3c0f0b823777d67c5ab', 'storytelling'),
                (111, 'B1', '5cf7874a252f65ff7b9ece11d26eba08', 'motivational'),
                (112, 'B1', '0319fb8c671f1ede8895a98bb1d10794', 'storytelling'),
                (113, 'B1', '0ef5992001881e469f712da6bf5160b3', 'storytelling'),
                (114, 'B1', '6d9a9e00c77e006e78f8e597f4ec662e', 'debate-reasoning'),
                (115, 'B2', '526a74309a014d37697886ed1e027a8f', 'work-business'),
                (116, 'B2', '27fcba8498b922eacea62cf35e4bce23', 'psychological'),
                (117, 'B2', 'dab12425af362a7c80426e3f53d06e26', 'education-research'),
                (118, 'B2', '6a62e13b016ab07eefd06f588cd36f0e', 'work-business'),
                (119, 'B2', '6fcfa79455d148ef0e59ae0c0ef05a60', 'philosophical'),
                (120, 'C1', '3c07593b66da822199982cc2cf443838', 'psychological'),
                (121, 'C1', '72bb68185fdc0c13de897f5490c3ae83', 'work-business'),
                (122, 'C1', '4e43176460ff6d7c107c37b945265611', 'debate-reasoning'),
                (123, 'C1', 'c96b586676c35c0363e23d7a2513f7e4', 'education-research'),
                (124, 'C1', '1c4960bb0ed7fbec3d3f5d6b6863997b', 'psychological'),
                (125, 'C2', '759de66c91af9860e3a4db8edee62ebd', 'society-public-policy'),
                (126, 'C2', 'c7219b46ac930b6df9de36f8b95caf82', 'psychological'),
                (127, 'C2', 'de76ca49a383ac77fab7079bc526b307', 'society-public-policy'),
                (128, 'C2', '58b7cdb331742456ff0ea8539e057035', 'psychological'),
                (129, 'C2', 'a38e18d0f54ce2afc9b0b0ab64d20507', 'psychological')
        )
        UPDATE exercises AS exercise
        SET topic_id = topic.topic_id
        FROM reviewed
        JOIN topics AS topic ON topic.slug = reviewed.topic_slug
        WHERE exercise.exercise_id = reviewed.exercise_id
          AND exercise.level = reviewed.level
          AND md5(exercise.source_text) = reviewed.source_fingerprint
          AND exercise.source_language_id = (SELECT language_id FROM languages WHERE code = 'bn')
          AND exercise.target_language_id = (SELECT language_id FROM languages WHERE code = 'en')
          AND exercise.topic_id = (SELECT topic_id FROM topics WHERE slug = 'others')
    """)


def downgrade() -> None:
    # Keep curated data on downgrade. The prior schema supports these topics,
    # and subsequent manual assignments cannot be distinguished reliably.
    pass
