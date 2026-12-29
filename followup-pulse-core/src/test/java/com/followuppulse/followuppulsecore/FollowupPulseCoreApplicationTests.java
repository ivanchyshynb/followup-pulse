package com.followuppulse.followuppulsecore;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
class FollowupPulseCoreApplicationTests {

    @Test
    void contextLoads() {
    }

}
